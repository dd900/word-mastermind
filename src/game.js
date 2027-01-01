/**
 * Returns a string of digits the same size as the words.
 * For each letter there's a:
 * - 0 if the letter is not present in the word
 * - 1 if the letter is present in the word but at another location
 * - 2 if the letter is not present in the word and placed correctly
 */
const computeResult = (guess, correct) => {
    const result = []
    const available = new Map()
    for (const letter of correct) {
        available[letter] = (available[letter] ?? 0) + 1
        result.push(0)
    }

    // check good letters placed correctly
    for (let i = 0; i < guess.length; i++) {
        const letter = guess[i]
        if (letter === correct[i]) {
            result[i] = 2
            available[letter]--
        }
    }

    // check good letters placed incorrectly
    for (let i = 0; i < guess.length; i++) {
        const letter = guess[i]
        if (letter === correct[i]) {
            continue
        }
        if (available[letter] ?? 0 > 0) {
            available[letter]--
            result[i] = 1
        }
    }

    return result.join("")
}

class Game {

    constructor(dictionary, options={}) {
        if (!Number.isInteger(options.totalAttempts) || options.totalAttempts < 1) {
            throw new Error("totalAttempts must be a positive integer")
        }
        this.totalAttempts = options.totalAttempts
        this.hardMode = options.hardMode === true
        this.dictionary = dictionary
        if (options.word) {
            if (!dictionary.hasWord(options.word)) {
                throw new Error(`Word not in dictionary: '${options.word}'`)
            }
        }
        this.word = (options.word || dictionary.selectRandomWord()).toUpperCase()
        this.finished = false
        this.won = false
        this.currentGuess = 0
        // Hard mode state, built from the feedback of accepted guesses:
        // positions that are confirmed, and the highest confirmed count of
        // each letter in any single attempt (never summed across attempts).
        this.fixedPositions = new Map()
        this.requiredCounts = new Map()
    }

    start() {
        return {
            totalAttempts: this.totalAttempts,
            wordLength: this.dictionary.getWordLength()
        }
    }

    /**
     * Returns null when the guess respects every hint revealed so far, or a
     * message naming the first broken constraint.
     */
    hardModeViolation(guess) {
        for (const [index, letter] of this.fixedPositions) {
            if (guess[index] !== letter) {
                return `Position ${index + 1} must be ${letter}`
            }
        }

        const guessCounts = new Map()
        for (const letter of guess) {
            guessCounts.set(letter, (guessCounts.get(letter) ?? 0) + 1)
        }
        for (const [letter, required] of this.requiredCounts) {
            if ((guessCounts.get(letter) ?? 0) < required) {
                return required === 1
                    ? `Guess must include ${letter}`
                    : `Use at least ${required} copies of ${letter}`
            }
        }
        return null
    }

    recordHints(guess, result) {
        const confirmedCounts = new Map()
        for (let i = 0; i < guess.length; i++) {
            const letter = guess[i]
            if (result[i] === "2") {
                this.fixedPositions.set(i, letter)
            }
            if (result[i] === "2" || result[i] === "1") {
                confirmedCounts.set(letter, (confirmedCounts.get(letter) ?? 0) + 1)
            }
        }
        for (const [letter, count] of confirmedCounts) {
            if (count > (this.requiredCounts.get(letter) ?? 0)) {
                this.requiredCounts.set(letter, count)
            }
        }
    }

    submitGuess(guess) {
        guess = String(guess ?? "").toUpperCase()
        if (!this.dictionary.hasWord(guess)) {
            return {
                error: "Not in dictionary"
            }
        }
        if (this.finished) {
            throw new Error("Game finished")
        }
        if (this.hardMode) {
            const violation = this.hardModeViolation(guess)
            if (violation !== null) {
                return {
                    error: violation,
                    hintViolation: true,
                }
            }
        }
        this.currentGuess++

        const result = computeResult(guess, this.word)
        if (this.hardMode) {
            this.recordHints(guess, result)
        }

        if (guess === this.word) {
            this.won = true
            this.finished = true
            return {
                finished: true,
                won: true,
                result,
            }
        }
        if (this.currentGuess >= this.totalAttempts) {
            this.finished = true
            return {
                result,
                finished: this.finished,
                word: this.word,
            }
        }

        return {
            result,
            currentGuess: this.currentGuess,
        }
    }
}

module.exports = { Game }
