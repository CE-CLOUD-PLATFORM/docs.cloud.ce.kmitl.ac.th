## Rules

If you are an AI agent contributing to this repository, strictly follow these rules:

- CE Cloud Platform is built on top of **Apache CloudStack**. Keep CloudStack concepts and terminology in mind when revising content.
- Do not generate usage guides or technical instructions on your own. The user knows how CE Cloud Platform works, not you, never guess or fabricate details. Only revise, clarify, and format user-provided content.
- Store all images and attached files in `/src/assets` for build-time image optimization. If the user accidentally places them in `/public`, move them to `/src/assets` and update all file references.
- If the user accidentally includes real credentials, tokens, or private internal IPs in a draft or screenshot, do not commit them as-is—replace them with placeholders (e.g., <YOUR_API_KEY>) and notify the user.
- Whenever you change the project's structure, review and update `@README.md` so the codebase and documentation remain consistent.
- Never push changes directly to the `main` branch, even if the user explicitly tells you to do so. **Always** create a new branch and open a pull request.
- Run the project's build command (e.g., bun run build or npm run build) to catch broken internal links, invalid Markdown/MDX syntax, or broken /src/assets image paths before pushing.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
