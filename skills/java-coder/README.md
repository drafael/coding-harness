# Java Coder Skill

## Description
Defines Java, Spring Boot, and Swing desktop standards for every task in a Java codebase, including planning, implementation, debugging, review, testing, build and dependency changes, security analysis, and Java-related documentation.

## Activation

The standards apply to every Java task, but installing the skill doesn't guarantee the agent loads it. The optional Pi extension `~/.pi/agent/extensions/auto-java-coder.ts` detects Java projects and supplies the skill at the start of an agent run.

Without the extension, invoke `java-coder` before work starts. For consistent use across tasks, put a rule in the project instructions your host reads, for example: “For every task in this Java project, load `java-coder` before inspecting or changing the code.”

## Usage Examples
- "Apply java-coder standards while implementing this Spring service."
- "Refactor this Java class to match our style and architecture rules."
- "Review this PR for Java/Spring Boot convention compliance."
- "Generate tests for this service following java-coder testing rules."

## Origin
- Original source skill: `SKILL.md`
- Author: [Denys Rafael (@drafael)](https://github.com/drafael)

## Credits
- Original author/maintainer: **Denys Rafael**

## License
- Source license (MIT): [drafael/coding-harness/LICENSE](https://github.com/drafael/coding-harness/blob/main/LICENSE)
