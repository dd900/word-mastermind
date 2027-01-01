# Word Mastermind

This game is a clone of [Wordle](https://www.powerlanguage.co.uk/wordle/).
It's like the [MasterMind game](https://en.wikipedia.org/wiki/Mastermind_(board_game)), but instead of colors you have to guess words.

## Why?

* The original game only allows one word per day. This one can be played endlessly.
* Can work with custom dictionary files

## Demo

You can try it out on Glitch:

* [English](https://word-mastermind.glitch.me/)
* [Romanian](https://word-mastermind.glitch.me/?dictName=ro-ro-5)
* [Romanian (6 letter words)](https://word-mastermind.glitch.me/?dictName=ro-ro-6)
* [Swedish](https://word-mastermind.glitch.me/?dictName=sv-se-5)
* [Dutch](https://word-mastermind.glitch.me/?dictName=nl-nl-5)

## How to Play

The goal of the game is to guess a target word.

To do so, you enter guesses and the game will provide feedback for each letter of your guess:

* a letter that is placed in the correct spot will be marked green
* a letter that is present in the target word, but incorrectly placed will be marked yellow
* the unmarked letters are simply not present in the target word

All submitted guesses have to be valid words.

To make it easy, the keyboard at the bottom of the screen will highlight the statuses of each letter: present (green), not present (dark gray), unknown (light gray).

## Game options

Above the board you can choose, before each game:

* the dictionary, shown with its language and word length
* the number of turns (attempts), 3 to 15
* hard mode: when on, every later guess must keep the letters already confirmed in place and reuse the letters already confirmed present

A `?dictName=ro-ro-5` link in the address bar preselects a dictionary for that visit. Your last choices are remembered in the browser.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3333` | Port the server listens on |
| `LISTEN_ADDRESS` | all interfaces | Address to bind |
| `TOTAL_ATTEMPTS` | `7` | Default number of turns, 3 to 15 |

Dictionaries are the files in `dict/`, named `<language>-<word length>` (for example `ro-ro-5`). Words with characters the keyboard cannot type, and duplicate words, are ignored when the file is loaded.

## Running the program

Clone this repo:

```
git clone https://github.com/clupasq/word-mastermind.git
cd word-mastermind
```

There are two options for running the program: with Node.js or in Docker.


### Running with Docker

The easiest option is to use Docker.
You can either pull the latest Docker image from the GitHub Repository, or build it yourself.

To pull the image:

```
docker pull ghcr.io/clupasq/word-mastermind:latest
```

To build the image:

```
cd word-mastermind
docker build -t word-mastermind .
cd ..
```

Once the image is available, you can start a container:

```
docker run --rm -p "3333:80" word-mastermind
```

Then, go to http://localhost:3333.


### Running with node

Make sure you have Node.JS 22 and yarn installed.

Install dependencies:
```
yarn install
```

Run the server:
```
yarn start
```

Open the application.


Go to your browser and navigate to http://localhost:3333


