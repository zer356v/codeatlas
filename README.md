# CodeAtlas

AI-powered documentation generator for VS Code. One click to generate beautiful, structured docs for any project or file.

## Features

- **Full Project Docs** — right-click any folder → `CodeAtlas: Generate Full Project Docs`
- **Single File Docs** — right-click any file → `📄 Generate Docs for This`
- **Beautiful Preview** — `.ca` files open as a rich visual panel with overview, features, architecture, modules, dataflow, stats and flowchart
- **Any Language** — works with TypeScript, JavaScript, Python, Java, Go, C++, and more

## Usage

1. Right-click a file or folder in the Explorer
2. Select **CodeAtlas: Generate Docs for This** or **CodeAtlas: Generate Full Project Docs**
3. Wait a few seconds — your `.ca` documentation file opens automatically

## Requirements

Internet connection required. Documentation is generated via the CodeAtlas backend powered by Groq AI.

## Extension Settings

| Setting | Default | Description |
|---|---|---|
| `codeatlas.backendUrl` | `https://codeatlas-backend.onrender.com` | CodeAtlas backend URL |

## License

MIT