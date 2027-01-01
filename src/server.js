const fastifyFactory = require("fastify")
const fastifyStatic = require("@fastify/static")
const crypto = require("crypto")
const path = require("path")

const {Game} = require("./game")
const {Dictionary} = require("./dictionary")

const MIN_ATTEMPTS = 3
const MAX_ATTEMPTS = 15
const DEFAULT_ATTEMPTS = 7
const GAME_IDLE_MS = 30 * 60 * 1000
const FINAL_TTL_MS = 10 * 60 * 1000
const MAX_FINAL_ENTRIES = 1000
const SWEEP_INTERVAL_MS = 60 * 1000

const buildServer = ({
    catalog,
    defaultDictionary,
    defaultAttempts = DEFAULT_ATTEMPTS,
    minAttempts = MIN_ATTEMPTS,
    maxAttempts = MAX_ATTEMPTS,
    now = () => Date.now(),
    logger = false,
    word = undefined,
} = {}) => {
    const fastify = fastifyFactory({ logger })

    // id -> {game, lastSeen}
    const gamesById = new Map()
    // id -> {body, expiresAt} for games that just finished
    const finalResponses = new Map()

    const generateId = () => {
        let id
        do {
            id = crypto.randomBytes(6).toString("base64url")
        } while (gamesById.has(id) || finalResponses.has(id))
        return id
    }

    const trimFinalResponses = () => {
        while (finalResponses.size > MAX_FINAL_ENTRIES) {
            finalResponses.delete(finalResponses.keys().next().value)
        }
    }

    const sweep = () => {
        const t = now()
        for (const [id, entry] of gamesById) {
            if (t - entry.lastSeen > GAME_IDLE_MS) {
                gamesById.delete(id)
            }
        }
        for (const [id, entry] of finalResponses) {
            if (entry.expiresAt <= t) {
                finalResponses.delete(id)
            }
        }
    }

    const sweepTimer = setInterval(sweep, SWEEP_INTERVAL_MS)
    if (sweepTimer.unref) {
        sweepTimer.unref()
    }
    fastify.addHook("onClose", async () => clearInterval(sweepTimer))

    fastify.register(fastifyStatic, {
        root: path.join(__dirname, "../assets/"),
    })

    fastify.get("/config", async () => ({
        defaultDictionary,
        defaultAttempts,
        minAttempts,
        maxAttempts,
    }))

    fastify.get("/dictionaries", async () =>
        [...catalog.entries()].map(([name, dictionary]) => Dictionary.describe(name, dictionary))
    )

    fastify.post("/game/start", async (req, reply) => {
        const {dictName, totalAttempts, hardMode} = req.body || {}

        let dictionary
        if (dictName === undefined || dictName === null || dictName === "") {
            dictionary = catalog.get(defaultDictionary)
        } else if (typeof dictName === "string" && catalog.has(dictName)) {
            dictionary = catalog.get(dictName)
        } else {
            return reply.code(400).send({ error: `Unknown dictionary: ${String(dictName)}` })
        }
        if (dictionary === undefined) {
            return reply.code(500).send({ error: "Default dictionary is not available" })
        }

        const attempts = totalAttempts === undefined ? defaultAttempts : totalAttempts
        if (!Number.isInteger(attempts) || attempts < minAttempts || attempts > maxAttempts) {
            return reply.code(400).send({
                error: `totalAttempts must be an integer between ${minAttempts} and ${maxAttempts}`
            })
        }

        if (hardMode !== undefined && typeof hardMode !== "boolean") {
            return reply.code(400).send({ error: "hardMode must be a boolean" })
        }

        const game = new Game(dictionary, {
            totalAttempts: attempts,
            hardMode: hardMode === true,
            word,
        })
        const id = generateId()
        gamesById.set(id, { game, lastSeen: now() })

        return {
            id,
            ...game.start(),
            hardMode: game.hardMode,
        }
    })

    fastify.post("/game/submit", async (req, reply) => {
        const {id, guess, turn} = req.body || {}
        const key = String(id ?? "")
        const entry = gamesById.get(key)

        if (entry === undefined) {
            const final = finalResponses.get(key)
            if (final !== undefined && final.expiresAt > now()) {
                return reply.code(409).send({ error: "Game already finished", ...final.body })
            }
            if (final !== undefined) {
                finalResponses.delete(key)
            }
            return reply.code(404).send({ error: "Game not found" })
        }

        if (now() - entry.lastSeen > GAME_IDLE_MS) {
            gamesById.delete(key)
            return reply.code(404).send({ error: "Game not found" })
        }

        if (typeof guess !== "string") {
            return reply.code(400).send({ error: "guess must be a string" })
        }

        // A client that lost the reply can recover its row without spending another turn.
        if (turn !== undefined && turn !== entry.game.currentGuess + 1) {
            if (entry.last && turn === entry.game.currentGuess && entry.last.guess === guess) {
                return entry.last.result
            }
            return reply.code(409).send({ error: "Turn out of sync. Start a new game." })
        }

        entry.lastSeen = now()

        let result
        try {
            result = entry.game.submitGuess(guess)
        } catch (err) {
            return reply.code(409).send({ error: err.message })
        }

        if (result.error) {
            if (result.hintViolation) {
                return reply.code(422).send({ error: result.error })
            }
            return result
        }

        entry.last = !result.finished && turn !== undefined ? {guess, result} : null
        if (result.finished) {
            gamesById.delete(key)
            const body = {
                finished: true,
                won: result.won === true,
                result: result.result,
            }
            if (!body.won) {
                body.word = result.word
            }
            finalResponses.set(key, { body, expiresAt: now() + FINAL_TTL_MS })
            trimFinalResponses()
        }

        return result
    })

    fastify.sweepGames = sweep
    return fastify
}

const start = async () => {
    let app
    try {
        const {catalog, problems} = await Dictionary.loadCatalog()
        for (const problem of problems) {
            console.warn("Dictionary problem: " + problem)
        }
        if (catalog.size === 0) {
            throw new Error("No usable dictionaries found in dict/")
        }

        let defaultAttempts = DEFAULT_ATTEMPTS
        if (process.env.TOTAL_ATTEMPTS !== undefined && process.env.TOTAL_ATTEMPTS !== "") {
            defaultAttempts = Number(process.env.TOTAL_ATTEMPTS)
            if (!Number.isInteger(defaultAttempts) || defaultAttempts < MIN_ATTEMPTS || defaultAttempts > MAX_ATTEMPTS) {
                throw new Error(`TOTAL_ATTEMPTS must be an integer between ${MIN_ATTEMPTS} and ${MAX_ATTEMPTS}`)
            }
        }

        const defaultDictionary = catalog.has("en-us-5") ? "en-us-5" : [...catalog.keys()][0]
        console.log("Current dictionaries: " + [...catalog.keys()])

        app = buildServer({ catalog, defaultDictionary, defaultAttempts, logger: true })

        const port = process.env.PORT || 3333
        const address = process.env.LISTEN_ADDRESS || ""

        await app.listen({ port: port, host: address })
    } catch (err) {
        if (app !== undefined) {
            app.log.error(err)
        } else {
            console.error(err.message)
        }
        process.exit(1)
    }
}

if (require.main === module) {
    start()
}

module.exports = {
    buildServer,
    start,
    MIN_ATTEMPTS,
    MAX_ATTEMPTS,
    DEFAULT_ATTEMPTS,
    GAME_IDLE_MS,
    FINAL_TTL_MS,
}
