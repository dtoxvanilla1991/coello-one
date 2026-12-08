# AI customization: Coello One

This guide records the shared strategy and official
references; detailed workspace agents and skills are intentionally local.

## Strategy

- Keep stable project constraints in the existing repository instructions.
  Put recurring procedures in small, on-demand skills; use a specialist only
  when its independent review or context isolation adds value.
- The named roles are Laura Gomez (design/accessibility), Olaf Gomez
  (quality/reliability), Lady Frances (performance), and Sir Winston
  (security/privacy/safety). Yuriy remains the architecture role in
  [AGENTS.md](../AGENTS.md). Names are fictional role labels, not credentials.
- Start with focused review agents, use current session model defaults rather
  than hard-coded model names, and judge results against representative tasks.
  Existing built-in reviewers can be preferable to another custom agent.
- Configure **VS Code Copilot** only. Claude Code and Codex guidance informed
  the strategy, but their different formats are not configured here.

## Local setup and privacy

Local agent definitions use `.github/agents/*.agent.md`; local skills use
`.github/skills/<skill>/SKILL.md`. The root [`.gitignore`](../.gitignore)
excludes those folders and `.github/hooks/`. These files exist only in the
working copy, are not available in a fresh clone or cloud session, and need
separate backup if they matter to you.

Git ignore is **not a security boundary**: tracked files remain tracked, files
can be force-added, and agents or tools may still read ignored files. Never put
tokens, customer data, or sensitive material in these definitions. Use
appropriate secret storage, tool permissions, and review before sharing data
with external services. Review changes before every commit.

In VS Code, choose the **Copilot** session target, then use **Chat: Open
Customizations** to inspect Agents and Skills. Start a new session and try each
role on a bounded task. Confirm its findings, tool activity, and lack of
unintended edits; neither a persona nor a tool list alone proves a security
boundary. If the editor opens a subfolder, check parent-repository discovery.

### Initial local skills

- `coello-checkout-review`: inspect bag, pricing, payment, stock, and webhook
  consistency with a test-mode-only validation checklist.
- `coello-storefront-verification`: choose focused storefront, locale,
  accessibility, and mobile checks for a change.

Only add another skill after a repeated, project-specific workflow warrants
one. Avoid duplicating CI, installed skills, or general reviewer prompts.

## Hook recommendations (not installed)

Copilot hooks are preview functionality and run commands automatically.
Keep existing Husky/CI checks as the authoritative shared gates. If recurring
problems justify hooks later, consider:

1. A narrowly tested pre-tool guard for explicitly prohibited destructive
   operations; allow legitimate commands and surface clear denials.
2. An opt-in post-edit check on changed files, using existing project tooling,
   without auto-modifying unrelated files.
3. A metadata-only diagnostic for troubleshooting, with no tool arguments,
   secrets, source text, or customer data in logs.

Before enabling any hook, review its executable and dependencies, confirm the
Copilot event schema, test allow/deny/error/timeout behavior in a disposable
session, and check for duplicate hooks. Do not assume hooks are a complete
sandbox or copy hook configurations between Claude, Codex, and Copilot.

## Official references

- [VS Code custom agents](https://code.visualstudio.com/docs/agent-customization/custom-agents)
  and [agent file reference](https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference):
  focused roles, tool selection, formats, and verification.
- [VS Code skills](https://code.visualstudio.com/docs/agent-customization/agent-skills)
  and [skill reference](https://code.visualstudio.com/docs/agents/reference/agent-skills-reference):
  on-demand workflows and supported discovery paths.
- [VS Code Copilot hooks](https://code.visualstudio.com/docs/agent-customization/hooks):
  preview status, harness-specific formats, and safe testing.
- [Anthropic feature overview](https://code.claude.com/docs/en/features-overview),
  [skills](https://code.claude.com/docs/en/skills),
  [subagents](https://code.claude.com/docs/en/sub-agents), and
  [hooks](https://code.claude.com/docs/en/hooks-guide): separate persistent
  context, reusable workflows, isolated work, and deterministic automation.
- [OpenAI AGENTS.md](https://developers.openai.com/codex/guides/agents-md),
  [subagents](https://developers.openai.com/codex/multi-agent), and
  [skills in practice](https://developers.openai.com/blog/skills-agents-sdk):
  keep instructions concise, delegate bounded independent work, and encode
  recurring verification rather than duplicating context.
