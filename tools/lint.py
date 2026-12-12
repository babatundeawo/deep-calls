import sys, re, pathlib, statistics

path = pathlib.Path(sys.argv[1])
text = path.read_text(encoding="utf-8").replace("\u2019", "'")
body, sep, refs = text.partition("\n## References")

# Long dashes and their look-alikes fail the file. The ordinary hyphen is allowed.
LONG_DASHES = "\u2012\u2013\u2014\u2015\u2212\ufe58\ufe63\uff0d"
FLAGS = "\u1eb9\u1eb8\u1ecd\u1ecc\u1e63\u1e62\u1ecb\u1eca\u1ee5\u1ee4\u1e45\u0323"

# Hard failures: these phrases never appear.
BANNED = [
    "delve", "it is important to note", "it is important to understand",
    "it is worth noting", "in conclusion", "furthermore", "moreover",
    "additionally", "tapestry", "testament to", "in today's",
    "navigating the complexities", "at the end of the day", "as we can see",
    "game changer", "let's unpack", "let us unpack", "here's the thing",
    "in a world where", "since the dawn of", "throughout history",
    "in an age of", "in a very real sense", "at its core", "shed light",
    "let us be clear", "dive into",
]

# Soft flags: each one must be earned or replaced.
REVIEW_WORDS = [
    "journey", "landscape", "navigate", "navigating", "profound", "nuanced",
    "ultimately", "resonate", "multifaceted", "a reminder that", "stunning",
    "devastating", "deeply",
]

CONTRAST = [
    r"\bnot (just|only|merely|simply)\b[^.?!]{0,80}\bbut\b",
    r"\b(it|this|that) (is|was|isn't|wasn't) not\b[^.?!]{0,80}[.;,:]\s*(it|this|that) (is|was)\b",
    r"\b(it|this|that)'s not\b[^.?!]{0,80}[.;,:]\s*(it|this|that)'s\b",
    r"\bisn't (just |only |merely )?(about|a|an)\b[^.?!]{0,80}[.;,:]\s*(it's|it is)\b",
]

# Compound numbers and ordinals must carry a hyphen: twenty-one, twenty-first.
TENS = r"(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)"
UNITS = r"(one|two|three|four|five|six|seven|eight|nine|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)"
COMPOUND_NUMBER = re.compile(r"\b" + TENS + " " + UNITS + r"\b", re.I)

# Likely missing hyphens before a noun. Each hit is a prompt, not a verdict.
MISSING_HYPHEN = re.compile(
    r"\b(self (?!and\b|is\b|was\b|to\b)[a-z]+"
    r"|well (known|meaning|loved|worn|trodden|placed|polished|preached|supplied|produced|read|rounded)"
    r"|(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty) (year|month|week|day|hour) olds?"
    r"|all (night|male|female|day|round|powerful|knowing|consuming)"
    r"|(god|spirit) (given|filled|led|empowered|breathed|inspired)"
    r"|(life|world|heart) (changing|shaking|breaking|warming)"
    r"|(long|short) term|so called|old fashioned|one sided|day to day|face to face"
    r"|(post|pre|anti|non) (nicene|colonial|reformation|christian|western|african|biblical|apostolic))\b",
    re.I)

issues, review = [], []

for n, line in enumerate(body.splitlines(), 1):
    if line.startswith("> \u2014 "):
        continue  # permitted attribution line
    if re.fullmatch(r"\s*-{3,}\s*", line):
        continue  # a Markdown rule, not prose
    if any(c in LONG_DASHES for c in line):
        issues.append(f"LONG DASH in body, line {n}: {line[:80]}")
    if re.search(r"\s-{1,3}\s|\w-{2,}\w|\s-{2,}\w", line):
        issues.append(f"HYPHEN USED AS A DASH, line {n}: {line[:80]}")
    if re.search(r"\d\s?-\s?\d", line):
        issues.append(f"NUMBER RANGE written with a hyphen; write 'to', line {n}: {line[:80]}")
    if line.lstrip().startswith("- "):
        review.append(f"List marker should be an asterisk, line {n}: {line[:60]}")
    if any(c in FLAGS for c in line):
        issues.append(f"POSSIBLE INDIGENOUS LANGUAGE, line {n}: {line[:80]}")

low = body.lower()
for phrase in BANNED:
    if phrase in low:
        issues.append(f"BANNED PHRASE: {phrase}")

for n, line in enumerate(refs.splitlines(), 1):
    if "\u2014" in line:
        issues.append(f"EM DASH in References, line {n}: {line[:80]}")

# Prose only: skip headings, block quotes, list lines, dividers, code.
prose = [l.strip() for l in body.splitlines()
         if l.strip() and not l.lstrip().startswith(("#", ">", "*", "`"))]
joined = " ".join(prose)
plow = joined.lower()
word_re = r"[A-Za-z']+"
pw = max(len(re.findall(word_re, joined)), 1)
sentences = [s for p in prose for s in re.split(r"(?<=[.!?])\s+", p) if s]

for m in COMPOUND_NUMBER.finditer(joined):
    issues.append(f"COMPOUND NUMBER needs a hyphen: '{m.group(0)}'")
for m in sorted(set(x.group(0).lower() for x in MISSING_HYPHEN.finditer(joined))):
    review.append(f"Possible missing hyphen: '{m}' (hyphenate before a noun, not after it)")
hyphens = len(re.findall(r"\w-\w", joined))
if pw > 800 and hyphens == 0:
    review.append("No hyphens at all in the prose: check compound modifiers (well-known, all-night, twenty-first)")

# Headings: plain, natural, and never the half-read passage device.
HEADING_BANNED = [
    r"everyone (quotes|knows|cites)",
    r"(almost )?(nobody|no one) (finishes|reads|completes|quotes)",
    r"never (finish|complete|read)",
    r"(half|unfinished|incomplete) (verse|passage|quote)",
]
for n, line in enumerate(body.splitlines(), 1):
    if line.startswith("#"):
        h = line.lstrip("#").strip()
        if any(re.search(p, h.lower()) for p in HEADING_BANNED):
            issues.append(f"HEADING uses the banned half-read passage device, line {n}: {h}")
        if len(h.split()) > 10:
            review.append(f"Heading too long, line {n}: {h}")
        if ":" in h or "?" in h:
            review.append(f"Heading has a colon or question mark; write it as a plain phrase, line {n}: {h}")
if re.search(r"(everyone|many|most)( of us)? (quote|quotes|know|cite)[^.?!]{0,60}(nobody|no one|few|rarely|hardly)[^.?!]{0,40}(finish|read|complete)", plow):
    review.append("Possible half-read passage device in the prose: cut it or fold it into one sentence")

for w in REVIEW_WORDS:
    c = plow.count(w)
    if c:
        review.append(f"'{w}' appears {c} time(s): earn it or replace it")

# The contrast formula is a device (antithesis) that turns into a tic. Twice at most.
hits = sum(len(re.findall(p, plow)) for p in CONTRAST)
if hits > 2:
    issues.append(f"CONTRAST FORMULA ('not X but Y' and cousins) used {hits} times; limit is two")

# Three questions in a row is a tic.
run = 0
for s in sentences:
    run = run + 1 if s.endswith("?") else 0
    if run >= 3:
        issues.append("THREE RHETORICAL QUESTIONS IN A ROW")
        break
if joined.count("?") > max(8, pw / 200):
    review.append(f"{joined.count('?')} question marks in the prose: too many questions?")

# Rhythm: sentence length and paragraph length should vary.
lengths = [len(re.findall(word_re, s)) for s in sentences]
if len(lengths) >= 20 and statistics.pstdev(lengths) < 7:
    review.append("Sentence lengths are too even: mix long and short")
plen = [len(re.findall(word_re, p)) for p in prose]
if len(plen) >= 8 and statistics.pstdev(plen) / statistics.mean(plen) < 0.35:
    review.append("Paragraph lengths are too even: let some run long and some stand alone")

# Colons and semicolons are in normal use. Flag only a heavy habit.
colons = sum(p.count(":") - len(re.findall(r"\d+:\d+", p)) for p in prose)
semis = joined.count(";")
if colons > max(10, pw / 150):
    review.append(f"{colons} colons in the prose: are some standing in for commas, full stops or parentheses?")
if semis > max(8, pw / 200):
    review.append(f"{semis} semicolons in the prose: rebuild some sentences")
if joined.count("\u2026") + joined.count("...") > 3:
    review.append("More than three ellipses: keep them rare")
if joined.count("!") > max(3, pw / 800):
    review.append(f"{joined.count('!')} exclamation marks: keep them for speech and real feeling")

# Speech: contractions where a person would use them.
contractions = len(re.findall(
    r"\b\w+n't\b|\b\w+'(re|ve|ll|d|m)\b|\b(it|that|there|here|what|who|he|she|let)'s\b", plow))
if pw > 800 and contractions < pw / 400:
    review.append(f"Only {contractions} contractions in {pw} words: does it sound spoken?")

words = len(re.findall(word_re, body))
print(f"Body word count: {words}")
if review:
    print("REVIEW (fix each, or keep it knowingly):")
    print("\n".join(review))
if issues:
    print("FAILED:")
    print("\n".join(issues))
    sys.exit(1)
print("PASSED: no long dashes, no banned phrases, no flagged characters.")
