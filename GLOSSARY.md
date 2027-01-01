# Word Mastermind

A single-player word guessing game: the player tries to find a hidden target word by submitting guesses and reading the per-letter feedback.

## Language

**Attempt**:
One submitted guess against the target **Word**. A **Game** ends when the player guesses the target **Word** or uses the last **Attempt**.
_Avoid_: turn, try (the UI labels the count "Turns"; the domain term is Attempt)

**Game**:
A single play of the hidden target **Word** under one set of **Game options**.

**Dictionary**:
A named set of **Playable words** of one **Word length**, supplied as a file in `dict/`.
_Avoid_: word list, word bank

**Playable word**:
A word in a **Dictionary** that the player can enter: only letters the on-screen keyboard offers. Words that cannot be entered are not playable and never become the target **Word**.

**Word length**:
The number of letters in every **Playable word** of a **Dictionary**.

**Game options**:
The **Dictionary** and the number of **Attempts** allowed, chosen by the player before the **Game** starts and fixed for that **Game**.
_Avoid_: settings (browser-stored preferences are not game options)

**Hint**:
What an **Attempt** reveals about the target **Word**: a letter in its correct position, or a letter known to be present at another position.

**Hard mode**:
An opt-in **Game option** in which every later **Attempt** must respect every **Hint** already revealed: fixed letters stay in place, and a confirmed count of a letter must appear in the guess.

**Share result**:
A short text summary of a finished **Game**: dictionary, **Attempts** used out of allowed, and one row per **Attempt**. It never reveals the **Word**.

**Saved preferences**:
The last **Game options** the player chose, remembered in the browser between visits. A saved preference is a suggestion, never a guarantee: it applies only if the server still allows it.
