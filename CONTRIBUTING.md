# Contributing to Drawly

Thank you for your interest in contributing to **Drawly** — an open-source platform for fair, randomized, and private name allocation events.

## Ways to Contribute

- **Report bugs or request features:** Open an issue at https://github.com/hashiiym/drawly/issues with clear reproduction steps or a concise proposal.
- **Submit improvements:** Fork the repository, create a feature branch from `main`, and open a pull request at https://github.com/hashiiym/drawly/pulls.

## Local Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/hashiiym/drawly.git
   cd drawly
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your Google OAuth and Apps Script test credentials as described in [README.md](README.md). Never commit `.env` or `.env.local`.

## Quality & Fairness Guidelines

Before opening a pull request, ensure all checks pass:

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

When changing core behavior, keep these principles intact:

- **Cryptographic fairness:** Never replace `crypto.randomInt()` with `Math.random()` or introduce bias into `src/lib/derangement.ts`.
- **Privacy & security:** Keep participant assignments private, preserve HMAC request signing and formula-injection sanitization, and never expose secrets or spreadsheet IDs to the client.
- **Minimal visual identity:** Keep platform UI aligned with Drawly's monochromatic design tokens without altering organizer-defined participant event themes.

## License

By contributing to Drawly, you agree that your contributions will be licensed under the [MIT License](LICENSE).
