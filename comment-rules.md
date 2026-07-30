# Comment axioms
- The default is 0 comments. All comments should earn their place.
- Assume the reader is looking at the code. Do not repeat what the code already says.
- Prefer a good var/function name, or a type. Fix the name and drop the comment.
- Current context belongs in the commit message, not a comment. git blame provides this context.
- Don't write up the debugging session that led here, and skip filler like "defensive check".

# Comments worth writing
- An API quirk you can't see at the call site (`api expects force: true`).
- A name that lies but can't be fixed yet (`legacy: notCold means cold`).
- Something that breaks, or would surprise the next person (`removing x throttles y`)

# How to write a comment
- Stick to the words the code uses. If the variable is called `messages`, don't call it a transcript.
- Prefer commenting on the callee, not the caller.
- Comments should sound human-authored. Plain wording, no em dashes, use natural cadence.
- Inline comments should be one line, around 8 words.
- If more is absolutely necessary, aim for less than 16.
- File or doc comments can be longer but should keep clarity.
