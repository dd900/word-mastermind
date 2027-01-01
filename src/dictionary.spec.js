const {Dictionary} = require("./dictionary")

describe("Dictionary", () => {

    describe("Creation", () => {

        describe("can create with a Set<string>", () => {
            const dictionary = new Dictionary(new Set([
                "robot",
                "super",
                "woods"
            ]))

            test("it recognizes words", () => {
                expect(dictionary.hasWord("robot")).toBe(true)
                expect(dictionary.hasWord("super")).toBe(true)
                expect(dictionary.hasWord("woods")).toBe(true)
            })

            test("it recognizes words regardless of capitalization", () => {
                expect(dictionary.hasWord("rOBot")).toBe(true)
                expect(dictionary.hasWord("SUPER")).toBe(true)
                expect(dictionary.hasWord("WoOdS")).toBe(true)
            })

            test("it rejects unknown words", () => {
                expect(dictionary.hasWord("sword")).toBe(false)
            })

            test("can select a word at random", () => {
                const selected = new Set();
                for (let i = 0; i < 20; i++) {
                    selected.add(dictionary.selectRandomWord());
                }
                expect(selected.size > 1).toBe(true)
            })

            test("fails for inconsistent word lengths", () => {
                expect(() => new Dictionary(["abc", "abcd"])).toThrow("Inconsistent word lengths")
            })

        })

        test("can create using a dictionary file", async () => {
            const dictionary = await Dictionary.create("en-us-5")
            expect(dictionary.hasWord("Zebra")).toBe(true)
            expect(dictionary.hasWord("yummy")).toBe(true)
            expect(dictionary.hasWord("zxzxz")).toBe(false)
        })

        test("can load a CRLF file (Windows line endings)", async () => {
            const dictionary = await Dictionary.create("nl-nl-5")
            expect(dictionary.getWordLength()).toBe(5)
            expect(dictionary.hasWord("aarde")).toBe(true)
        })

    })

    describe("Sanitizing", () => {

        test("trims CR and whitespace, uppercases, and drops blank lines", () => {
            const dictionary = Dictionary.fromText("  crane \r\n\r\nslate\r\n", "en-us-5")
            expect(dictionary.words).toEqual(["CRANE", "SLATE"])
            expect(dictionary.getWordLength()).toBe(5)
            expect(dictionary.hasWord("crane")).toBe(true)
        })

        test("removes duplicate words", () => {
            const dictionary = Dictionary.fromText("crane\nCRANE\nslate\n", "en-us-5")
            expect(dictionary.words).toEqual(["CRANE", "SLATE"])
            expect(dictionary.getWordCount()).toBe(2)
        })

        test("drops words with characters the keyboard cannot type", () => {
            const dictionary = Dictionary.fromText("gödel\ncrane\n", "ro-ro-5")
            expect(dictionary.words).toEqual(["CRANE"])
            expect(dictionary.skippedWords).toEqual(["GÖDEL"])
        })

        test("a dictionary with no playable words has no word length", () => {
            const dictionary = Dictionary.fromText("gödel\n", "ro-ro-5")
            expect(dictionary.getWordCount()).toBe(0)
            expect(dictionary.getWordLength()).toBeUndefined()
        })

        test("fails when playable words differ in length", () => {
            expect(() => Dictionary.fromText("crane\nslates\n", "en-us-6")).toThrow("Inconsistent word lengths")
        })

    })

    describe("Catalog", () => {

        test("can get all available dictionaries", async () => {
            const dicts = await Dictionary.getAllAvailableDictionaries();
            expect(dicts.has("en-us-5")).toBe(true)
            expect(dicts.get("en-us-5").hasWord("robot")).toBe(true)
        })

        test("reports sanitized counts and labels for picker entries", async () => {
            const {catalog, problems} = await Dictionary.loadCatalog()

            expect(catalog.has("nl-nl-5")).toBe(true)
            const nl = Dictionary.describe("nl-nl-5", catalog.get("nl-nl-5"))
            expect(nl).toEqual({
                name: "nl-nl-5",
                language: "nl-nl",
                label: "Dutch (Netherlands) · 5 letters",
                wordLength: 5,
                wordCount: catalog.get("nl-nl-5").getWordCount(),
            })
            expect(nl.wordCount).toBeGreaterThan(3000)
            expect(problems.some(p => p.startsWith("ro-ro-5") && p.includes("GÖDEL"))).toBe(true)
        })

    })

})
