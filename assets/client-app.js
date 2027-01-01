function read(key) {
    try { return JSON.parse(localStorage.getItem('wm.' + key)) } catch { return null }
}
function save(key, value) {
    try { localStorage.setItem('wm.' + key, JSON.stringify(value)) } catch { /* private browsing */ }
}

async function request(path, body) {
    const response = await fetch(path, body && {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    })
    const data = await response.json()
    if (response.status === 409 && data.finished) return data
    if (!response.ok || data.error) {
        throw Object.assign(new Error(data.error || 'Request failed'), {status:response.status})
    }
    return data
}

const theme = matchMedia('(prefers-color-scheme: dark)')
const previous = document.cookie.split('; ').find(c => c.startsWith('darkMode='))
new Vue({
    el: '#app',
    data: {
        keyboard: [[...'QWERTYUIOP'], [...'ASDFGHJKL'], ['Enter', ...'ZXCVBNM', 'Backspace']],
        colors: ['absent','present','correct'],
        descriptions: ['absent','wrong position','correct position'],
        dark: read('dark') ?? (previous ? previous === 'darkMode=true' : theme.matches),
        contrast: read('contrast') === true,
        config:null, catalog:[], draft:{}, game:null, rows:[], guess:'', finished:null,
        busy:false, expired:false, error:'', copied:false, fallback:''
    },
    computed: {
        limits() {
            const {minAttempts,maxAttempts} = this.config
            return Array.from({length:maxAttempts-minAttempts+1}, (_,i) => minAttempts+i)
        },
        ranks() {
            const best = {}
            for (const {guess,result} of this.rows) {
                for (let i=0; i<guess.length; i++) {
                    if (!(guess[i] in best) || result[i] > best[guess[i]]) best[guess[i]] = result[i]
                }
            }
            return best
        },
        feedback() {
            if (!this.rows.length) return ''
            return Array.from({length:this.game.wordLength}, (_,i) => this.describe(this.rows.length,i+1)).join(', ')
        }
    },
    methods: {
        toggle(key) {
            this[key] = !this[key]
            save(key,this[key])
        },
        async load() {
            this.busy = true
            this.error = ''
            try {
                const [config,catalog] = await Promise.all([request('/config'), request('/dictionaries')])
                this.config = config
                this.catalog = catalog
                const saved = read('options') || {}
                const link = new URLSearchParams(location.search).get('dictName')
                const known = name => catalog.some(d => d.name === name)
                this.draft = {
                    dictName: [link,saved.dictName].find(known) || config.defaultDictionary,
                    totalAttempts: this.limits.includes(saved.totalAttempts) ? saved.totalAttempts : config.defaultAttempts,
                    hardMode: saved.hardMode === true
                }
                this.initialDictionary = this.draft.dictName
            } catch {
                this.error = 'Unable to load game options. Check your connection.'
                this.busy = false
                return
            }
            this.busy = false
            await this.startGame(false)
        },
        async startGame(explicit = true) {
            if (this.busy) return
            const old = this.game
            if (this.rows.length && !this.finished && !this.expired && !confirm('End this game and start a new one?')) {
                const {dictName,totalAttempts,hardMode} = old
                this.draft = {dictName,totalAttempts,hardMode}
                this.$refs.board.focus()
                return
            }
            this.busy = true
            this.error = ''
            try {
                const data = await request('/game/start',this.draft)
                const {dictName} = this.draft
                if (explicit) {
                    // A link changes this visit only, even when the player changes Turns.
                    const saved = read('options') || {}
                    const unchanged = (old?.dictName ?? this.initialDictionary) === dictName
                    save('options', {dictName:unchanged ? saved.dictName : dictName,
                        totalAttempts:data.totalAttempts, hardMode:data.hardMode})
                }
                this.game = {...data,dictName}
                this.unconfirmed = null
                this.rows = []
                this.guess = this.fallback = ''
                this.copied = this.expired = false
                this.finished = null
                await this.$nextTick()
                this.$refs.board.scrollTop = 0
                this.$refs.board.focus({preventScroll:true})
            } catch (e) {
                this.error = e.status ? e.message : 'Could not start the game. Try again.'
            } finally { this.busy = false }
        },
        letter(n,i) {
            const word = this.rows[n-1]?.guess ?? (n === this.rows.length+1 ? this.guess : '')
            return word[i-1] || ''
        },
        describe(n,i) {
            const row = this.rows[n-1]
            return row ? `${row.guess[i-1]}, ${this.descriptions[row.result[i-1]]}` : this.letter(n,i) || 'Empty'
        },
        onKey(event) {
            if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
            if (event.target.closest('select,input,textarea')) return
            if (event.key === 'Enter' && event.target.closest('button')) return
            if (!/^[a-z]$|^Enter$|^Backspace$/i.test(event.key)) return
            event.preventDefault()
            if (event.repeat && event.key !== 'Backspace') return
            if (event.key === 'Enter' && this.finished) this.startGame()
            else this.input(event.key)
        },
        input(key) {
            if (!this.game || this.busy || this.finished || this.expired) return
            if (this.unconfirmed && key !== 'Enter') return
            this.error = ''
            if (key === 'Enter') return this.submitWord()
            if (key === 'Backspace') this.guess = this.guess.slice(0,-1)
            else if (this.guess.length < this.game.wordLength) this.guess += key.toUpperCase()
            this.$refs.board.focus({preventScroll:true})
        },
        async submitWord() {
            const guess = this.guess
            if (guess.length !== this.game.wordLength) {
                this.error = `Enter ${this.game.wordLength} letters`
                return
            }
            this.busy = true
            try {
                const data = await request('/game/submit',{id:this.game.id,guess,turn:this.rows.length+1})
                if (data.finished) this.finished = data
                // A cached 409 describes the previous submission, not the retry.
                const scored = data.error ? this.unconfirmed : guess
                if (scored) this.rows.push({guess:scored,result:data.result})
                this.unconfirmed = null
                this.guess = ''
            } catch (e) {
                this.unconfirmed = !e.status || e.status >= 500 ? guess : null
                this.expired = e.status === 404
                this.error = this.expired ? 'Game not found. Start a new game.' :
                    this.unconfirmed ? 'Connection lost. Press Enter to retry this guess.' : e.message
            } finally {
                this.busy = false
                await this.$nextTick()
                const board = this.$refs.board
                const target = board.querySelector('.current') || board.children[this.rows.length-1]
                target?.scrollIntoView({block:'nearest'})
            }
        },
        async copyResult() {
            const game = this.game
            const score = this.finished.won ? this.rows.length : 'X'
            const header = `Word Mastermind · ${game.dictName} · ${score}/${game.totalAttempts}${game.hardMode ? ' ★' : ''}`
            const grid = this.rows.map(row => [...row.result].map(r => ['⬜','🟨','🟩'][r]).join(''))
            const text = [header,...grid].join('\n')
            try {
                await navigator.clipboard.writeText(text)
                if (this.game !== game) return
                this.copied = true
                clearTimeout(this.copyTimer)
                this.copyTimer = setTimeout(() => { this.copied = false },1800)
            } catch {
                if (this.game !== game) return
                this.fallback = text
                await this.$nextTick()
                this.$refs.share.select()
            }
        }
    },
    mounted() {
        document.addEventListener('keydown',this.onKey)
        theme.addEventListener('change', e => {
            if (read('dark') === null && !previous) this.dark = e.matches
        })
        this.load()
    }
})
