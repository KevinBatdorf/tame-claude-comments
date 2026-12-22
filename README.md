A Claude Code plugin to better manage aggressive commenting from Claude. It blocks the first `git commit` of every code change, injects your comment rules as the denial reason, and lets the retry through.

Current rules are a work in progress as I use the plugin myself. Please open an issue or PR if you have suggestions.

## Install

Don't trust any Claude plugins you find on GitHub. They can run arbitrary code on your machine. Only install plugins you trust. Fork this repo and update the command below to point to your fork.

```bash
claude plugin marketplace add <your-github-username>/tame-claude-comments
claude plugin install tame-claude-comments@tame-claude-comments
```

Restart the session to load it.

To ship a change from your fork, bump the version in `.claude-plugin/plugin.json` and merge to main. The included workflow tags it and cuts a release.

## Customize

You may want different settings per project.

First match wins. The file found replaces the others.

A project's rules file is ignored if it, or its `.claude` folder, is a symlink. Otherwise a repo you clone could point it at a private file on your computer.

| Location | Scope |
| --- | --- |
| `<repo>/.claude/comment-rules.md` | This project. |
| `~/.claude/comment-rules.md` | You, everywhere. |
| `comment-rules.md` in this plugin | The shipped default. |

Commits touching only docs or data (`md`, `txt`, `json`, `lock`, `po`, images, fonts) pass untouched. To sweep only specific file types, add this anywhere in your rules file:

```markdown
<!-- allow-list="js,ts,php" -->
```
