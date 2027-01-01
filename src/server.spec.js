const {buildServer, GAME_IDLE_MS, FINAL_TTL_MS} = require("./server")
const {Dictionary} = require("./dictionary")

const dict = (name, words) => Dictionary.fromText(words.join("\n"), name)

const catalog = new Map([
    ["en-us-5", dict("en-us-5", ["crane", "rebut", "cream", "croak", "crime", "rerun", "areno"])],
    ["ro-ro-5", dict("ro-ro-5", ["abaca", "gödel", "abace"])],
])

const makeApp = (options = {}) => {
    let clock = 1000000
    const app = buildServer({
        catalog,
        defaultDictionary: "en-us-5",
        defaultAttempts: 7,
        now: () => clock,
        ...options,
    })
    app.setClock = (value) => { clock = value }
    return app
}

const startGame = async (app, body = {}) => {
    const res = await app.inject({ method: "POST", url: "/game/start", payload: body })
    return res
}

const submit = async (app, id, guess) => {
    return app.inject({ method: "POST", url: "/game/submit", payload: { id, guess } })
}

let app
afterEach(async () => {
    if (app) {
        await app.close()
        app = undefined
    }
})

describe("GET /config and /dictionaries", () => {

    test("/config returns defaults and limits", async () => {
        app = makeApp()
        const res = await app.inject({ method: "GET", url: "/config" })
        expect(res.statusCode).toBe(200)
        expect(res.json()).toEqual({
            defaultDictionary: "en-us-5",
            defaultAttempts: 7,
            minAttempts: 3,
            maxAttempts: 15,
        })
    })

    test("/dictionaries lists usable dictionaries with labels and counts", async () => {
        app = makeApp()
        const res = await app.inject({ method: "GET", url: "/dictionaries" })
        expect(res.statusCode).toBe(200)
        const list = res.json()
        expect(list).toEqual([
            {
                name: "en-us-5",
                language: "en-us",
                label: "English (US) · 5 letters",
                wordLength: 5,
                wordCount: 7,
            },
            {
                name: "ro-ro-5",
                language: "ro-ro",
                label: "Romanian (Romania) · 5 letters",
                wordLength: 5,
                wordCount: 2,
            },
        ])
    })

})

describe("POST /game/start", () => {

    test("starts with server defaults when nothing is sent", async () => {
        app = makeApp()
        const res = await startGame(app)
        expect(res.statusCode).toBe(200)
        const body = res.json()
        expect(typeof body.id).toBe("string")
        expect(body.id.length).toBeGreaterThan(0)
        expect(body.totalAttempts).toBe(7)
        expect(body.wordLength).toBe(5)
        expect(body.hardMode).toBe(false)
    })

    test("accepts chosen dictionary, attempts and hard mode", async () => {
        app = makeApp()
        const res = await startGame(app, { dictName: "ro-ro-5", totalAttempts: 3, hardMode: true })
        expect(res.statusCode).toBe(200)
        expect(res.json()).toMatchObject({
            totalAttempts: 3,
            wordLength: 5,
            hardMode: true,
        })
    })

    test("rejects an unknown dictionary instead of falling back", async () => {
        app = makeApp()
        const res = await startGame(app, { dictName: "xx-xx-5" })
        expect(res.statusCode).toBe(400)
        expect(res.json().error).toMatch(/Unknown dictionary/)
    })

    test.each([2, 16, 7.5, "7", null])("rejects totalAttempts %p", async (totalAttempts) => {
        app = makeApp()
        const res = await startGame(app, { totalAttempts })
        expect(res.statusCode).toBe(400)
        expect(res.json().error).toMatch(/totalAttempts/)
    })

    test("rejects a non-boolean hardMode", async () => {
        app = makeApp()
        const res = await startGame(app, { hardMode: "yes" })
        expect(res.statusCode).toBe(400)
        expect(res.json().error).toMatch(/hardMode/)
    })

})

describe("POST /game/submit", () => {

    test("unknown game id is a 404 with an error", async () => {
        app = makeApp()
        const res = await submit(app, "missing", "crane")
        expect(res.statusCode).toBe(404)
        expect(res.json().error).toBe("Game not found")
    })

    test("missing guess is a 400", async () => {
        app = makeApp()
        await app.ready()
        const res = await app.inject({ method: "POST", url: "/game/start", payload: { totalAttempts: 3 } })
        const id = res.json().id
        const bad = await app.inject({ method: "POST", url: "/game/submit", payload: { id } })
        expect(bad.statusCode).toBe(400)
    })

    test("a word outside the dictionary keeps the existing 200 error shape", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()
        const out = await submit(app, id, "zzzzz")
        expect(out.statusCode).toBe(200)
        expect(out.json()).toEqual({ error: "Not in dictionary" })
    })

    test("a win removes the live game and repeat submissions get 409 with the final state", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()

        const win = await submit(app, id, "crane")
        expect(win.statusCode).toBe(200)
        expect(win.json()).toEqual({ finished: true, won: true, result: "22222" })

        const again = await submit(app, id, "crane")
        expect(again.statusCode).toBe(409)
        const body = again.json()
        expect(body).toEqual({
            error: "Game already finished",
            finished: true,
            won: true,
            result: "22222",
        })
        expect(body.word).toBeUndefined()
    })

    test("a loss reveals the word, and the 409 repeat keeps it", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app, { totalAttempts: 3 })).json()

        await submit(app, id, "rebut")
        await submit(app, id, "cream")
        const last = await submit(app, id, "rebut")
        expect(last.statusCode).toBe(200)
        expect(last.json()).toEqual({
            result: "11000",
            finished: true,
            word: "CRANE",
        })

        const repeat = await submit(app, id, "rebut")
        expect(repeat.statusCode).toBe(409)
        expect(repeat.json()).toEqual({
            error: "Game already finished",
            finished: true,
            won: false,
            result: "11000",
            word: "CRANE",
        })
    })

    test("hard mode violation is 422, specific, and consumes no attempt", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app, { hardMode: true })).json()

        const first = await submit(app, id, "rerun")
        expect(first.statusCode).toBe(200)
        expect(first.json()).toEqual({ result: "11001", currentGuess: 1 })

        // Missing the required E.
        const violation = await submit(app, id, "croak")
        expect(violation.statusCode).toBe(422)
        expect(violation.json()).toEqual({ error: "Guess must include E" })

        // Still attempt 2, not 3. RERUN again satisfies the confirmed E and N.
        const next = await submit(app, id, "rerun")
        expect(next.statusCode).toBe(200)
        expect(next.json()).toEqual({ result: "11001", currentGuess: 2 })
    })

    test("an idle game expires and returns 404", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()

        app.setClock(1000000 + GAME_IDLE_MS + 1)
        const res = await submit(app, id, "crane")
        expect(res.statusCode).toBe(404)
        expect(res.json().error).toBe("Game not found")
    })

    test("resending a lost reply with the same turn replays the result without spending another turn", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()

        const first = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "rebut", turn: 1 } })
        expect(first.statusCode).toBe(200)
        expect(first.json()).toEqual({ result: "11000", currentGuess: 1 })

        const replay = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "rebut", turn: 1 } })
        expect(replay.statusCode).toBe(200)
        expect(replay.json()).toEqual({ result: "11000", currentGuess: 1 })

        const next = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "cream", turn: 2 } })
        expect(next.statusCode).toBe(200)
        expect(next.json()).toEqual({ result: "22110", currentGuess: 2 })
    })

    test("a turn out of sync is a 409 and does not score", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()

        const first = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "rebut", turn: 1 } })
        expect(first.statusCode).toBe(200)

        const stale = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "cream", turn: 1 } })
        expect(stale.statusCode).toBe(409)
        expect(stale.json()).toEqual({ error: "Turn out of sync. Start a new game." })

        const ok = await app.inject({ method: "POST", url: "/game/submit", payload: { id, guess: "cream", turn: 2 } })
        expect(ok.statusCode).toBe(200)
        expect(ok.json()).toEqual({ result: "22110", currentGuess: 2 })
    })

    test("a finished game's cached result expires and becomes 404", async () => {
        app = makeApp({ word: "CRANE" })
        await app.ready()
        const { id } = (await startGame(app)).json()
        await submit(app, id, "crane")

        app.setClock(1000000 + FINAL_TTL_MS + 1)
        const res = await submit(app, id, "crane")
        expect(res.statusCode).toBe(404)
    })

})
