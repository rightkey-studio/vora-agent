// The numbers of the task board (docs/dsh-plugin/task-board.md), in one place.

/** How often the same task may be sent back among partners before they stop and the user is asked. */
export const RETURNS_MAX = 3
export const TITLE_MAX = 80
export const GOAL_MAX = 2000
export const STEPS_MAX = 4000
export const DUTY_MAX = 1000
export const REASON_MAX = 300
/** What the lead of a group may put to the user: a question, and ready answers to it, none or this many. */
export const QUESTION_MAX = 500
export const OPTIONS_MIN = 2
export const OPTIONS_MAX = 4
export const OPTION_MAX = 60
/** How many of the user's messages go into a group a partner opens, and how far back they are looked for. */
export const SAID_MAX = 5
export const SAID_WINDOW = 200
/** How much of a result, and of what is asked, a card carries: the rest is in the conversation. */
export const RESULT_SHOWN = 2000
export const ASK_SHOWN = 300
/** How many rows a plan has at most, those the host adds (thoughts nobody decided on) included. */
export const PLAN_ROWS = 20
/** How many tasks a partner is shown at once, and how many thoughts of its own it may leave for the user. */
export const VIEW_ROWS = 50
export const CANDIDATES_MAX = 20
/** How long what happens is gathered before the board is worked out again. */
export const LOOK_MS = 120
