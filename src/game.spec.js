const {Game} = require("./game")
const {Dictionary} = require("./dictionary")

const DICT = new Dictionary([
    "super",
    "robot",
    "blood",
    "zebra"
])

const HARD_DICT = new Dictionary([
    "crane",
    "rebut",
    "cream",
    "croak",
    "crime",
    "rerun",
    "areno",
    "crate",
    "riven"
])

describe("Game", () => {

    describe("creation", () => {

        test("can create a game with explicit options", () => {
            const g = new Game(DICT, { totalAttempts: 5 })
            expect(DICT.hasWord(g.word)).toBe(true)
        })

        test("requires an attempt count from the caller", () => {
            expect(() => new Game(DICT)).toThrow("totalAttempts must be a positive integer")
            expect(() => new Game(DICT, { totalAttempts: 0 })).toThrow("totalAttempts must be a positive integer")
            expect(() => new Game(DICT, { totalAttempts: 2.5 })).toThrow("totalAttempts must be a positive integer")
        })

        test("can specify a word", () => {
            const g = new Game(DICT, {
                totalAttempts: 5,
                word: "zebra"
            })
            expect(g.word).toBe("ZEBRA")
        })

        test("if specified word is not in dictionary, fail", () => {
            expect(() =>
                new Game(DICT, {
                    totalAttempts: 5,
                    word: "noope"
                })).toThrow("Word not in dictionary: 'noope'")
        })

        test("hard mode defaults off", () => {
            expect(new Game(DICT, { totalAttempts: 5 }).hardMode).toBe(false)
            expect(new Game(DICT, { totalAttempts: 5, hardMode: true }).hardMode).toBe(true)
        })

    })

    describe("start", () => {

        test("returns correct parameters", () => {
            const g = new Game(DICT, { totalAttempts: 5 })

            expect(g.start()).toEqual({
                totalAttempts: 5,
                wordLength: 5,
            })
        })

    })

    describe("gameplay", () => {

        describe("guessing", () => {
            const g = new Game(DICT, { totalAttempts: 5, word: "zebra" })
            const result = g.submitGuess("zebra");

            test("guess", () => {
                expect(result).toEqual({
                    finished: true,
                    won: true,
                    result: "22222"
                })
            })

            test("no further submits allowed after winning", () => {
                expect(() => g.submitGuess("robot"))
                    .toThrow("Game finished")
            })
        })

        describe("incorrect guesses", () => {
            const g = new Game(DICT, { totalAttempts: 5, word: "robot" })

            test("invalid word rejected", () => {
                expect(g.submitGuess("aaaaa")).toEqual({
                    error: "Not in dictionary"
                })
            })

            test("valid words - correct signals", () => {
                expect(g.submitGuess("zebra")).toEqual({
                    result: "00210",
                    currentGuess: 1,
                })
                expect(g.submitGuess("blood")).toEqual({
                    result: "10120",
                    currentGuess: 2,
                })
            })


        })

        test("finish in exactly 5 attempts", () => {
            const g = new Game(DICT, { totalAttempts: 5, word: "robot" })

            for (let i = 0; i < 4; i++) {
                const result = g.submitGuess("zebra");
                expect(result.word).toBeUndefined();
                expect(result.finished).toBeUndefined();
            }

            const finalResult = g.submitGuess("robot");
            // When the game is over, reveal guess
            expect(finalResult.won).toBe(true);
            expect(finalResult.finished).toBe(true);

            // Subsequent calls get an error
            expect(() => g.submitGuess("robot")).toThrow("")
        })

        test("after 5 attempts, the game ends", () => {
            const g = new Game(DICT, { totalAttempts: 5, word: "robot" })

            for (let i = 0; i < 4; i++) {
                const result = g.submitGuess("zebra");
                expect(result.word).toBeUndefined();
                expect(result.finished).toBeUndefined();
            }

            const finalResult = g.submitGuess("zebra");
            // When the game is over, reveal guess
            expect(finalResult.word).toEqual("ROBOT");
            expect(finalResult.finished).toBe(true);

            // Subsequent calls get an error
            expect(() => g.submitGuess("robot")).toThrow("")
        })

    })

    describe("hard mode", () => {

        test("off by default: a guess may ignore revealed hints", () => {
            const g = new Game(HARD_DICT, { totalAttempts: 5, word: "CRANE" })
            expect(g.submitGuess("CREAM").result).toBe("22110")
            // Ignores the green C and R and the yellow A and E.
            expect(g.submitGuess("REBUT").result).toBe("11000")
        })

        test("rejects a guess that moves a confirmed letter", () => {
            const g = new Game(HARD_DICT, { totalAttempts: 5, hardMode: true, word: "CRANE" })
            expect(g.submitGuess("CREAM")).toEqual({ result: "22110", currentGuess: 1 })

            expect(g.submitGuess("ARENO")).toEqual({
                error: "Position 1 must be C",
                hintViolation: true,
            })
            expect(g.submitGuess("CROAK")).toEqual({
                error: "Guess must include E",
                hintViolation: true,
            })

            // Rejections consume no attempt.
            expect(g.currentGuess).toBe(1)
            // CRATE keeps C at 1, R at 2, and includes the required A and E.
            expect(g.submitGuess("CRATE")).toEqual({ result: "22202", currentGuess: 2 })
        })

        test("confirms the highest count seen in a single attempt, never a sum", () => {
            const g = new Game(HARD_DICT, { totalAttempts: 5, hardMode: true, word: "CRANE" })

            // Two attempts that each show a single yellow R and E on a target
            // with one R. Summing would demand two R's later.
            expect(g.submitGuess("RERUN").result).toBe("11001")
            expect(g.submitGuess("RERUN").result).toBe("11001")
            expect(g.requiredCounts.get("R")).toBe(1)

            // A guess with one R must be accepted after that. Summing the two
            // rows would require two R's and reject this word.
            expect(g.submitGuess("RIVEN")).toEqual({ result: "10011", currentGuess: 3 })
            expect(g.requiredCounts.get("R")).toBe(1)
        })

        test("requires the confirmed number of copies of one letter", () => {
            const g = new Game(HARD_DICT, { totalAttempts: 5, hardMode: true, word: "CRANE" })
            // Confirm two letters that are each single in the target, then a
            // dictionary word with a repeated letter exercises the count rule
            // via state.
            g.fixedPositions.clear()
            g.requiredCounts.set("E", 2)
            expect(g.submitGuess("CREAM")).toEqual({
                error: "Use at least 2 copies of E",
                hintViolation: true,
            })
            expect(g.currentGuess).toBe(0)
        })

        test("a hard-mode win still has to satisfy the hints", () => {
            const g = new Game(HARD_DICT, { totalAttempts: 5, hardMode: true, word: "CRANE" })
            expect(g.submitGuess("CREAM")).toEqual({ result: "22110", currentGuess: 1 })
            expect(g.submitGuess("CRANE")).toEqual({
                finished: true,
                won: true,
                result: "22222",
            })
        })

    })

})
