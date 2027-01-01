const fs = require("fs")
const path = require("path")
const {promisify} = require("util")

const readFileAsync = promisify(fs.readFile)
const readdirAsync = promisify(fs.readdir)

// Letters the on-screen keyboard offers. A word containing anything else
// can never be typed by the player, so it never becomes a target word.
const PLAYABLE_LETTERS = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZ")

const LANGUAGE_NAMES = {
    "en-us": "English (US)",
    "nl-nl": "Dutch (Netherlands)",
    "ro-ro": "Romanian (Romania)",
    "sv-se": "Swedish (Sweden)",
}

const isPlayable = (word) => [...word].every((letter) => PLAYABLE_LETTERS.has(letter))

class Dictionary {

    constructor(words) {
        this.length = undefined;
        this.words = [];
        for (const w of words) {
            if (this.length === undefined) {
                this.length = w.length
            } else if (this.length !== w.length) {
                throw new Error("Inconsistent word lengths")
            }

            this.words.push(w.toUpperCase())
        }
        this.wordSet = new Set(this.words)
        this.name = undefined
        this.skippedWords = []
    }

    hasWord(word) {
        return this.wordSet.has(word.toUpperCase())
    }

    selectRandomWord() {
        const randomIndex = Math.floor(Math.random() * this.words.length)
        return this.words[randomIndex]
    }

    getWordLength() {
        return this.length
    }

    getWordCount() {
        return this.words.length
    }

}

const DICT_DIR = path.join(__dirname, "../dict/");

Dictionary.fromText = (contents, name) => {
    const seen = new Set()
    const words = []
    const skippedWords = []

    for (const line of contents.split(/\r?\n/)) {
        const word = line.trim().toUpperCase()
        if (word.length === 0 || seen.has(word)) {
            continue
        }
        seen.add(word)
        if (!isPlayable(word)) {
            skippedWords.push(word)
            continue
        }
        words.push(word)
    }

    const dictionary = new Dictionary(words)
    dictionary.name = name
    dictionary.skippedWords = skippedWords
    return dictionary
}

Dictionary.create = async (dictFileName) => {
    const contents = await readFileAsync(path.join(DICT_DIR, dictFileName), "utf8")
    return Dictionary.fromText(contents, dictFileName)
}

Dictionary.languageCode = (dictName) => {
    const match = /^(.+)-(\d+)$/.exec(dictName)
    return match ? match[1] : dictName
}

Dictionary.languageName = (dictName) => {
    const code = Dictionary.languageCode(dictName)
    return LANGUAGE_NAMES[code] || code.toUpperCase()
}

Dictionary.labelFor = (dictionary) =>
    `${Dictionary.languageName(dictionary.name)} · ${dictionary.getWordLength()} letters`

Dictionary.describe = (name, dictionary) => ({
    name,
    language: Dictionary.languageCode(name),
    label: Dictionary.labelFor(dictionary),
    wordLength: dictionary.getWordLength(),
    wordCount: dictionary.getWordCount(),
})

/**
 * Reads every file in dict/. Unusable dictionaries are left out of the
 * catalog and reported in problems; one bad file never takes down the rest.
 */
Dictionary.loadCatalog = async () => {
    const files = (await readdirAsync(DICT_DIR)).sort()

    const catalog = new Map()
    const problems = []

    for (const f of files) {
        try {
            const dictionary = await Dictionary.create(f)
            if (dictionary.getWordCount() === 0) {
                problems.push(`${f}: no playable words, excluded`)
                continue
            }
            if (dictionary.skippedWords.length > 0) {
                const sample = dictionary.skippedWords.slice(0, 5).join(", ")
                problems.push(`${f}: skipped ${dictionary.skippedWords.length} unplayable word(s): ${sample}`)
            }
            catalog.set(f, dictionary)
        } catch (err) {
            problems.push(`${f}: ${err.message}, excluded`)
        }
    }

    return {catalog, problems}
}

Dictionary.getAllAvailableDictionaries = async () => {
    const {catalog} = await Dictionary.loadCatalog()
    return catalog
}

module.exports = { Dictionary, PLAYABLE_LETTERS }
