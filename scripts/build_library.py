#!/usr/bin/env python3
"""Build the Hörzimmer library from summaries/*.txt.

Each German file has a Quellenprüfung block, then a line "Summary begins here.",
then the spoken text. The English file may be the spoken text only.
Chapters start at a paragraph that is only a heading, for example
"Snap eins: …", "Was bringt mir das?", "Fazit.",
"Die wichtigsten Erkenntnisse.", "Ein Blick aus der Tradition.",
"What's in it for me?", "Final summary.", "Key takeaways." or
"A view from the tradition."

The first spoken line must be:
  Dies ist eine Zusammenfassung von {Titel} von {Autor}.
  This is a summary of {Title} by {Author}.

Nothing is added to or removed from the text after the marker. The narration
is that text, split into chapters, word for word.

Optional header fields, one per line, before the marker:
  Sprache: de
  Sprache: en
  Stimme: de-DE-KillianNeural

Audio is generated with edge-tts (no API key). Chapters whose text, voice and
rate are unchanged are skipped. Output:
  public/audio/{id}/{nn}.mp3
  public/audio/{id}/hashes.json
  public/library.json

Usage:
  npm run books
  npm run books -- --check
  npm run books -- --only steiner-theosophie
  npm run books -- --force
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SUMMARIES = ROOT / "summaries"
PUBLIC = ROOT / "public"
AUDIO_ROOT = PUBLIC / "audio"

MARKER = "Summary begins here."

# Superseded sources. Dropping these names into summaries/ does not publish them.
EXCLUDED = {
    "1913-emmerson.txt",
    "steiner-esoteric-cosmology.txt",
}

ORDER = [
    "steiner-philosophie-der-freiheit",
    "steiner-theosophie",
    "steiner-erkenntnisse-hoeherer-welten",
    "steiner-christentum-mystische-tatsache",
    "steiner-geheimwissenschaft",
    "steiner-ga94-kosmogonie-okkultismus-johannes",
    "steiner-fuenftes-evangelium",
    "spengler-untergang-des-abendlandes",
    "1913-emmerson-v2",
    "holland-dominion",
    "ibrahim-sword-and-scimitar",
    "buchanan-unnecessary-war",
]

VOICES = {
    "de": ("de-DE-KillianNeural", "+0%"),
    "en": ("en-US-AndrewNeural", "-6%"),
}

INTRO_DE = re.compile(r"^Dies ist eine Zusammenfassung von (.+) von ([^.]+)\.$")
INTRO_EN = re.compile(r"^This is a summary of (.+) by (.+)\.$")
HEADING = re.compile(
    r"^(?:"
    r"(?:Snap|Blink)\s+\S.+"
    r"|Fazit\.?"
    r"|Die wichtigsten Erkenntnisse\.?"
    r"|Ein Blick aus der Tradition\.?"
    r"|Was bringt mir das\?"
    r"|What's in it for me\?"
    r"|Final summary\.?"
    r"|Key takeaways\.?"
    r"|A view from the tradition\.?"
    r")$",
    re.IGNORECASE,
)
HASH_SUFFIX = re.compile(r"_[0-9a-f]{4}$")


def book_id(path: Path) -> str:
    return HASH_SUFFIX.sub("", path.stem)


def normalize(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    if text.startswith("\ufeff"):
        text = text[1:]
    return text


def header_map(header: str) -> dict[str, str]:
    found: dict[str, str] = {}
    for line in header.split("\n"):
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        key = key.strip().lower()
        if key in {"sprache", "stimme", "language", "voice"}:
            found[key] = value.strip()
    return found


def is_heading(paragraph: str) -> bool:
    if "\n" in paragraph.strip():
        return False
    line = paragraph.strip()
    if len(line) > 240:
        return False
    return bool(HEADING.match(line))


def parse_file(path: Path) -> dict:
    raw = normalize(path.read_text(encoding="utf-8"))
    if MARKER in raw:
        header, _, body = raw.partition(MARKER)
        # The marker line itself is never spoken. A following blank line is whitespace.
        body = body.strip()
    else:
        header, body = "", raw.strip()
    if not body:
        raise SystemExit(f"{path.name}: nothing to speak")

    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", body) if part.strip()]
    first_line = paragraphs[0].split("\n", 1)[0].strip()
    de = INTRO_DE.match(first_line)
    en = INTRO_EN.match(first_line)
    if not de and not en:
        raise SystemExit(
            f"{path.name}: the first spoken line must introduce title and author.\n"
            "  Dies ist eine Zusammenfassung von {Titel} von {Autor}.\n"
            "  This is a summary of {Title} by {Author}."
        )

    meta = header_map(header)
    if de:
        title, author = de.group(1).strip(), de.group(2).strip()
        language = "de"
    else:
        assert en is not None
        title, author = en.group(1).strip(), en.group(2).strip()
        language = "en"
    if meta.get("sprache") in {"de", "en"} or meta.get("language") in {"de", "en"}:
        language = meta.get("sprache") or meta.get("language") or language

    voice, rate = VOICES[language]
    if meta.get("stimme"):
        voice = meta["stimme"]
    elif meta.get("voice"):
        voice = meta["voice"]

    chapters: list[dict] = []
    current: dict | None = None

    def start(title_text: str, speak_title: bool) -> dict:
        chapter = {
            "title": title_text.strip(),
            "speak_title": speak_title,
            "paragraphs": [],
        }
        chapters.append(chapter)
        return chapter

    for paragraph in paragraphs:
        if is_heading(paragraph):
            current = start(paragraph.strip(), True)
            continue
        if current is None:
            # The opening line is the chapter title and is spoken once, unchanged.
            current = start(paragraph.strip(), True)
            continue
        current["paragraphs"].append(paragraph)

    if not chapters:
        raise SystemExit(f"{path.name}: no chapters parsed")

    spoken = []
    for index, chapter in enumerate(chapters):
        text = spoken_text(chapter)
        if not text:
            raise SystemExit(f"{path.name}: chapter {index} is empty")
        spoken.append(text)

    narration = "\n\n".join(spoken)
    source_paragraphs = [part.strip() for part in re.split(r"\n\s*\n", body) if part.strip()]
    source_text = "\n\n".join(source_paragraphs)
    if narration != source_text:
        raise SystemExit(
            f"{path.name}: narrated text does not match the source after the marker.\n"
            f"source chars {len(source_text)}, narration chars {len(narration)}"
        )

    return {
        "id": book_id(path),
        "source": path.name,
        "title": title,
        "author": author,
        "language": language,
        "voice": voice,
        "rate": rate,
        "quellenpruefung": header.strip(),
        "chapters": [
            {
                "index": index,
                "title": chapter["title"],
                "speak_title": chapter["speak_title"],
                "paragraphs": chapter["paragraphs"],
                "spoken": spoken[index],
            }
            for index, chapter in enumerate(chapters)
        ],
    }


def spoken_text(chapter: dict) -> str:
    """Join the heading and the following paragraphs without changing a word."""
    parts: list[str] = []
    if chapter["speak_title"]:
        parts.append(chapter["title"].strip())
    parts.extend(part.strip() for part in chapter["paragraphs"] if part.strip())
    return "\n\n".join(parts)


def chapter_hash(voice: str, rate: str, text: str) -> str:
    # cues-v2: audio and sentence timings are produced in one pass.
    payload = f"cues-v2\n{voice}\n{rate}\n{text}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def normalize_match(text: str) -> str:
    text = text.lower().replace("ß", "ss")
    text = re.sub(r"[^\w\s]", " ", text, flags=re.UNICODE)
    return re.sub(r"\s+", " ", text).strip()


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [part.strip() for part in parts if part.strip()]


def align_cues(chapter: dict, boundaries: list[dict], duration: float) -> list[dict]:
    """Map edge-tts sentence boundaries onto the original sentences.

    The displayed words stay the summary text. The times come from the
    boundary events of the same synthesis that wrote the MP3. If the service
    returns no boundaries, the chapter duration is shared by sentence length.
    """
    pieces: list[tuple[str, int, str]] = []
    if chapter.get("speak_title"):
        title = chapter["title"].strip()
        spoken = title if title[-1:] in ".?!" else f"{title}."
        pieces.append((title, -1, spoken))
    for index, paragraph in enumerate(chapter["paragraphs"]):
        for sentence in split_sentences(paragraph):
            pieces.append((sentence, index, sentence))

    if not pieces:
        return []

    def proportional(total_seconds: float) -> list[dict]:
        weights = [max(len(normalize_match(spoken)), 1) for _, _, spoken in pieces]
        total = sum(weights) or 1
        cursor = 0.0
        cues: list[dict] = []
        for (text, paragraph, _), weight in zip(pieces, weights):
            span = total_seconds * weight / total
            start = round(cursor, 2)
            end = round(min(total_seconds, cursor + span), 2)
            cues.append({"text": text, "start": start, "end": max(end, round(start + 0.05, 2)), "paragraph": paragraph})
            cursor += span
        if cues:
            cues[-1]["end"] = round(total_seconds, 2)
        return cues

    if not boundaries or duration <= 0:
        return proportional(max(duration, 0.3))

    weights = [max(len(normalize_match(spoken)), 1) for _, _, spoken in pieces]
    bound_weights = [max(len(normalize_match(item["text"])), 1) for item in boundaries]
    origin_total = sum(weights)
    bound_total = sum(bound_weights)

    def time_at(char_pos: float) -> float:
        char_pos = min(max(char_pos, 0), bound_total)
        walked = 0
        for item, weight in zip(boundaries, bound_weights):
            next_pos = walked + weight
            if char_pos <= next_pos or next_pos == bound_total:
                span = item["end"] - item["start"]
                fraction = 0 if weight == 0 else (char_pos - walked) / weight
                return item["start"] + span * fraction
            walked = next_pos
        return boundaries[-1]["end"]

    cues: list[dict] = []
    walked = 0
    for (text, paragraph, _), weight in zip(pieces, weights):
        start_char = walked / origin_total * bound_total
        walked += weight
        end_char = walked / origin_total * bound_total
        start = round(time_at(start_char), 2)
        end = round(max(time_at(end_char), start + 0.05), 2)
        cues.append({"text": text, "start": start, "end": end, "paragraph": paragraph})
    if cues:
        cues[0]["start"] = 0
        cues[-1]["end"] = round(max(cues[-1]["end"], duration), 2)
    return cues


def load_hashes(directory: Path) -> dict[str, str]:
    path = directory / "hashes.json"
    if not path.exists():
        return {}
    return json.loads(path.read_text(encoding="utf-8"))


def probe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return round(float(out), 2)


async def synthesize(text: str, voice: str, rate: str, dest: Path) -> list[dict]:
    """Write the MP3 and return sentence boundaries from the same synthesis."""
    import edge_tts
    from edge_tts.constants import TICKS_PER_SECOND

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".part.mp3")
    last_error: Exception | None = None
    for attempt in range(4):
        try:
            communicate = edge_tts.Communicate(
                text,
                voice,
                rate=rate,
                boundary="SentenceBoundary",
                connect_timeout=30,
                receive_timeout=300,
            )
            audio = bytearray()
            boundaries: list[dict] = []
            async for chunk in communicate.stream():
                if chunk["type"] == "audio":
                    audio.extend(chunk["data"])
                elif chunk["type"] == "SentenceBoundary":
                    start = float(chunk["offset"]) / TICKS_PER_SECOND
                    end = float(chunk["offset"] + chunk["duration"]) / TICKS_PER_SECOND
                    boundaries.append(
                        {
                            "text": str(chunk.get("text") or ""),
                            "start": round(start, 3),
                            "end": round(end, 3),
                        }
                    )
            if len(audio) < 800:
                raise RuntimeError(f"audio too small ({len(audio)} bytes)")
            tmp.write_bytes(audio)
            tmp.replace(dest)
            boundaries.sort(key=lambda item: item["start"])
            return boundaries
        except Exception as error:  # network hiccups are common on the free endpoint
            last_error = error
            if tmp.exists():
                tmp.unlink()
            await asyncio.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"{dest.name}: {last_error}")


async def build(books: list[dict], force: bool) -> None:
    sem = asyncio.Semaphore(3)
    jobs: list[asyncio.Task] = []

    async def one(book: dict, chapter: dict, dest: Path) -> None:
        async with sem:
            print(f"  speak {book['id']} / {chapter['index']:02d} {chapter['title']}", flush=True)
            chapter["boundaries"] = await synthesize(chapter["spoken"], book["voice"], book["rate"], dest)

    for book in books:
        directory = AUDIO_ROOT / book["id"]
        directory.mkdir(parents=True, exist_ok=True)
        previous = {} if force else load_hashes(directory)
        used: set[str] = set()
        for chapter in book["chapters"]:
            digest = chapter_hash(book["voice"], book["rate"], chapter["spoken"])
            filename = f"{chapter['index']:02d}.mp3"
            dest = directory / filename
            used.add(filename)
            chapter["audio"] = f"/audio/{book['id']}/{filename}"
            chapter["hash"] = digest
            cues_path = directory / f"{chapter['index']:02d}.cues.json"
            if dest.exists() and cues_path.exists() and previous.get(filename) == digest and not force:
                chapter["duration"] = probe_duration(dest)
                chapter["cues"] = json.loads(cues_path.read_text(encoding="utf-8"))
                continue
            jobs.append(asyncio.create_task(one(book, chapter, dest)))

        for stale in directory.glob("*.mp3"):
            if stale.name not in used:
                stale.unlink()
        for stale in directory.glob("*.cues.json"):
            if f"{stale.name.removesuffix('.cues.json')}.mp3" not in used:
                stale.unlink()

    if jobs:
        results = await asyncio.gather(*jobs, return_exceptions=True)
        failures = [result for result in results if isinstance(result, Exception)]
        if failures:
            for failure in failures:
                print(f"ERROR: {failure}", file=sys.stderr)
            raise SystemExit(f"{len(failures)} chapter(s) failed")

    for book in books:
        directory = AUDIO_ROOT / book["id"]
        hashes = {f"{chapter['index']:02d}.mp3": chapter["hash"] for chapter in book["chapters"]}
        hashes["voice"] = book["voice"]
        hashes["rate"] = book["rate"]
        (directory / "hashes.json").write_text(
            json.dumps(hashes, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        for chapter in book["chapters"]:
            mp3 = directory / f"{chapter['index']:02d}.mp3"
            if "duration" not in chapter:
                chapter["duration"] = probe_duration(mp3)
            if "cues" not in chapter:
                chapter["cues"] = align_cues(chapter, chapter.get("boundaries") or [], chapter["duration"])
                (directory / f"{chapter['index']:02d}.cues.json").write_text(
                    json.dumps(chapter["cues"], ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )
        book["duration"] = round(sum(chapter["duration"] for chapter in book["chapters"]), 2)


def library_payload(books: list[dict]) -> dict:
    def order_key(book: dict) -> tuple[int, str]:
        try:
            return (ORDER.index(book["id"]), book["title"])
        except ValueError:
            return (len(ORDER), book["title"].lower())

    ordered = sorted(books, key=order_key)
    return {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "books": [
            {
                "id": book["id"],
                "title": book["title"],
                "author": book["author"],
                "language": book["language"],
                "voice": book["voice"],
                "duration": book["duration"],
                "quellenpruefung": book["quellenpruefung"],
                "chapters": [
                    {
                        "index": chapter["index"],
                        "title": chapter["title"],
                        "paragraphs": chapter["paragraphs"],
                        "audio": chapter["audio"],
                        "duration": chapter["duration"],
                        "cues": chapter.get("cues") or [],
                    }
                    for chapter in book["chapters"]
                ],
            }
            for book in ordered
        ],
    }


def collect(only: str | None) -> list[dict]:
    if not SUMMARIES.exists():
        raise SystemExit(f"missing folder {SUMMARIES}")
    paths = sorted(SUMMARIES.glob("*.txt"))
    books: list[dict] = []
    seen: dict[str, str] = {}
    for path in paths:
        if path.name in EXCLUDED:
            print(f"skip superseded {path.name}")
            continue
        if only and book_id(path) != only and path.stem != only:
            continue
        book = parse_file(path)
        if book["id"] in seen:
            raise SystemExit(f"duplicate id {book['id']} from {seen[book['id']]} and {path.name}")
        seen[book["id"]] = path.name
        books.append(book)
    if not books:
        raise SystemExit("no summaries found")
    return books


def print_report(books: list[dict]) -> None:
    for book in books:
        minutes = book["duration"] / 60 if "duration" in book else 0
        print(
            f"{book['id']}: {book['title']} — {book['author']} "
            f"[{book['language']}/{book['voice']}] "
            f"{len(book['chapters'])} chapters"
            + (f", {minutes:.1f} min" if minutes else "")
        )
        for chapter in book["chapters"]:
            extra = f" ({chapter['duration']:.0f}s)" if "duration" in chapter else ""
            print(f"  {chapter['index']:02d} {chapter['title']}{extra}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate Hörzimmer audio and library.json")
    parser.add_argument("--check", action="store_true", help="parse only, do not call the voice")
    parser.add_argument("--force", action="store_true", help="regenerate every chapter")
    parser.add_argument("--only", help="build a single book id or file stem")
    args = parser.parse_args()

    books = collect(args.only)
    if args.check:
        print_report(books)
        return

    asyncio.run(build(books, args.force))
    if args.only:
        # Keep every other book already present in library.json.
        existing_path = PUBLIC / "library.json"
        fresh = {book["id"]: book for book in books}
        if existing_path.exists():
            previous = json.loads(existing_path.read_text(encoding="utf-8"))
            merged = []
            seen = set()
            for old in previous.get("books", []):
                if old["id"] in fresh:
                    merged.append(fresh.pop(old["id"]))
                    seen.add(old["id"])
                else:
                    merged.append(old)
            merged.extend(fresh.values())
            payload_books = []
            # Re-parse shape: merged may already be client shape. Rebuild from `books` plus olds.
            # Simpler path: only --only when the full set is in memory. If others are missing
            # from this run, keep their client records and replace the one we built.
            client = library_payload(books)["books"]
            by_id = {item["id"]: item for item in client}
            output = []
            used = set()
            for old in previous.get("books", []):
                if old["id"] in by_id:
                    output.append(by_id[old["id"]])
                    used.add(old["id"])
                else:
                    output.append(old)
            for item in client:
                if item["id"] not in used:
                    output.append(item)
            payload = {
                "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "books": output,
            }
        else:
            payload = library_payload(books)
    else:
        payload = library_payload(books)

    PUBLIC.mkdir(parents=True, exist_ok=True)
    target = PUBLIC / "library.json"
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    total = sum(book["duration"] for book in payload["books"])
    print(f"wrote {target} ({len(payload['books'])} books, {total / 60:.1f} min)")
    print_report([book for book in books])


if __name__ == "__main__":
    main()
