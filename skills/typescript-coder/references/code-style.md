# Code Style

Follow the style of the package and files you are changing. Where the project has no applicable rule or consistent convention, use the [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html). For JavaScript in a mixed project, use the [Google JavaScript Style Guide](https://google.github.io/styleguide/jsguide.html).

## Identify the project style

1. Read the repository and package instructions, contribution guide, and any style guide they adopt. Examples include Airbnb, Microsoft’s TypeScript coding guidelines, StandardJS, Shopify Web Config, and internal guides.
2. Check the rules that actually apply to the file. Follow inherited presets, package overrides, file patterns, and CI scripts. Use the configured formatter for layout and `.editorconfig` for whitespace it leaves open. A dependency in a lockfile alone does not establish a style.
3. For decisions the project leaves open, compare nearby handwritten files of the same kind. Look for consistent naming, imports, exports, and formatting. Ignore generated and vendored code as examples.

Apply the fallback only to unresolved decisions. For example, if a package uses StandardJS without semicolons, keep omitting them. If only indentation is configured, preserve it and check nearby code before applying Google’s other conventions.

## Google fallback

For new or changed code without a local convention:

- Use `UpperCamelCase` for classes, interfaces, and type aliases. Use `lowerCamelCase` for functions, methods, parameters, and local variables. Do not prefix interfaces with `I`.
- Use two spaces per indentation level, single quotes for ordinary strings, and semicolons to terminate statements.
- Prefer `const` unless the binding is reassigned. Use `let` for reassignment, not `var`.

Apply the same rules in reviews. Do not flag a deliberate project convention as a Google style violation. Do not install a preset, change tooling, or reformat unrelated code to enforce the fallback.
