# Skills

Project skills for Claude Code. Each skill is a folder containing a `SKILL.md`.

## How to add a skill

1. Create a folder: `.claude/skills/<skill-name>/` (kebab-case name).
2. Add `SKILL.md` with frontmatter followed by instructions:

   ```markdown
   ---
   name: skill-name
   description: One line saying what the skill does and WHEN to use it. Claude uses this to decide whether to load it.
   ---

   # Instructions
   Step-by-step guidance, conventions, commands, gotchas.
   ```
3. Optionally put supporting files (templates, scripts, reference docs) in the same folder and reference them from `SKILL.md`.

## How Claude uses them

- Claude sees each skill's `name` and `description`, and loads the full `SKILL.md` when the task matches.
- You can also invoke one directly with `/<skill-name>`.
- Keep descriptions specific; keep `SKILL.md` focused. Move long reference material to separate files.

## Rules

- One skill = one job.
- No secrets in skill files (this folder is committed to git).
- Update or delete skills that become outdated.
