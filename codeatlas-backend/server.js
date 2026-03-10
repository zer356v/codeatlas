const express = require('express');
const cors = require('cors');
const Groq = require('groq-sdk');
const path = require('path');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

app.get('/', (req, res) => {
  res.json({ status: 'CodeAtlas Backend Running!' });
});

app.post('/generate', async (req, res) => {
  try {
    const { scannedData } = req.body;
    if (!scannedData) {
      return res.status(400).json({ error: 'No scanned data provided' });
    }

    const isFile = scannedData.scanType === 'file';

    // ── Call 1: Main documentation ──
    const docCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: `You are a senior developer writing documentation about your own project.
You write like a human — clear, direct, natural English. Not like an AI.

WRITING STYLE:
- Write like you are explaining to a colleague over coffee
- No buzzwords: no "robust", "seamless", "leverage", "utilize", "comprehensive"
- No AI phrases: no "furthermore", "in conclusion", "it is worth noting", "plays a crucial role"
- Overview: plain sentences, say exactly what the project is and does
- Features: detailed and specific — explain what the feature does, how it works in the code, what the user experiences. Minimum 3-4 sentences per feature. Use real file names and library names you see in the code.
- Example of good feature: "The photo gallery is built using GalleryLayout.tsx and pulls image data from Gallerydata.ts. Each category like Branded Moments and Urban Pulse has its own page component under src/pages/gallary. When a user clicks any image, Lightbox.tsx opens it full screen with left and right arrow navigation. Framer Motion handles the smooth open and close animation."
- Example of bad feature: "The gallery provides a comprehensive image viewing solution."

ANALYSIS ORDER:
1. Read index.html — get real project name from title tag
2. Read main.tsx and App.tsx — understand routing and structure
3. Read each page component — understand what features exist
4. Read package.json — understand what libraries are used and for what
5. Read README — understand stated purpose
6. Write based only on what you actually saw

RULES:
- Never use markdown (no **, no ##, no bullets with *)
- Only use @tags format
- Every word must come from what you actually see in the code`
        },
        {
          role: 'user',
          content: buildPrompt(scannedData)
        }
      ],
      model: 'llama-3.3-70b-versatile',
      temperature: 0.4,
      max_tokens: 8192
    });

    let documentation = docCompletion.choices[0].message.content;

    // ── For folder/project scan: auto-build @modules from real file paths ──
    if (!isFile) {
      const folderMap = buildFolderMap(scannedData);
      const modulesSection = buildModulesSection(folderMap);
      documentation = documentation + '\n' + modulesSection;
    }

    // ── Call 2: Flowchart ──
    const flowCompletion = await groq.chat.completions.create({
      messages: [
        {
          role: 'system',
          content: `You are CodeAtlas flowchart engine.
RULES:
- Return ONLY valid Mermaid graph TD syntax
- No explanation text, no markdown backticks, no comments
- Short node labels max 5 words
- Use --> for arrows, { } for decisions, ([ ]) for start/end
- Maximum 20 nodes`
        },
        {
          role: 'user',
          content: buildFlowchartPrompt(scannedData)
        }
      ],
      model: 'llama-3.3-70b-versatile',
      temperature: 0.2,
      max_tokens: 2048
    });

    const flowchart = flowCompletion.choices[0].message.content.trim();
    res.json({ documentation, flowchart });

  } catch (error) {
    console.error('Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ── Auto folder map — reads real file paths, works for any language ──
function buildFolderMap(scannedData) {
  const folderMap = {};

  scannedData.files.forEach(f => {
    const parts = f.relativePath.split(/[/\\]/);
    const folder = parts.length > 1
      ? parts.slice(0, -1).join('/')
      : scannedData.targetName;

    if (!folderMap[folder]) folderMap[folder] = [];
    folderMap[folder].push(path.basename(f.relativePath));
  });

  const SKIP = ['node_modules', '.next', 'venv', 'dist', '.git', 'chunks', 'cache', '__pycache__', 'out', 'build'];
  const filtered = {};
  Object.keys(folderMap)
    .filter(f => !SKIP.some(skip => f.includes(skip)))
    .slice(0, 30)
    .forEach(k => { filtered[k] = folderMap[k]; });

  return filtered;
}

// ── Build @modules — no @end inside to prevent regex break ──
function buildModulesSection(folderMap) {
  const moduleBlocks = Object.entries(folderMap).map(([folder, files]) => {
    return `@module ${folder}\n@files ${files.join(', ')}`;
  }).join('\n\n');

  return `@modules\n${moduleBlocks}\n@end`;
}

// ── Collect key files — entry points first then biggest files ──
function collectKeyFiles(scannedData) {
  const ENTRY_NAMES = [
    'index.html', 'main.tsx', 'App.tsx', 'index.tsx',
    'main.ts', 'index.js', 'main.js', 'app.js', 'app.ts',
    'index.py', 'main.py', 'app.py', 'manage.py', 'wsgi.py',
    'Main.java', 'Application.java', 'Program.cs', 'Startup.cs',
    'main.go', 'main.cpp', 'main.c', 'index.php',
    'server.js', 'server.ts', 'routes.py', 'urls.py'
  ];

  const entryFiles = scannedData.files.filter(f =>
    ENTRY_NAMES.some(e => path.basename(f.relativePath) === e) &&
    !f.relativePath.includes('node_modules') &&
    !f.relativePath.includes('.next')
  );

  const bigFiles = scannedData.files
    .filter(f => ['.py', '.ts', '.tsx', '.js', '.java', '.go', '.cpp', '.c', '.cs', '.rb', '.php', '.html'].includes(f.extension))
    .filter(f => !f.relativePath.includes('.next'))
    .filter(f => !f.relativePath.includes('node_modules'))
    .filter(f => !f.relativePath.includes('vite-env'))
    .filter(f => !f.relativePath.includes('.d.ts'))
    .filter(f => !f.relativePath.includes('chunks'))
    .filter(f => !f.relativePath.includes('test'))
    .sort((a, b) => b.lines - a.lines)
    .slice(0, 6);

  const seen = new Set();
  return [...entryFiles, ...bigFiles].filter(f => {
    if (seen.has(f.relativePath)) return false;
    seen.add(f.relativePath);
    return true;
  }).slice(0, 14);
}

// ── Flowchart prompt ──
function buildFlowchartPrompt(scannedData) {
  const isFile = scannedData.scanType === 'file';

  if (isFile) {
    const file = scannedData.files[0];
    return `Analyze this code and generate a Mermaid flowchart showing the logic flow.

FILE: ${file.relativePath}
LANGUAGE: ${file.extension}

CODE:
${file.content.split('\n').slice(0, 100).join('\n')}

Return ONLY Mermaid code. Example:
graph TD
    A([Component Starts]) --> B[Step One]
    B --> C{Decision?}
    C -->|Yes| D[Do This]
    C -->|No| E[Do That]
    D --> F([End])
    E --> F`;

  } else {
    const keyFiles = scannedData.files
      .filter(f => ['.py', '.ts', '.tsx', '.js', '.java', '.go', '.cpp', '.c', '.cs', '.rb', '.php'].includes(f.extension))
      .filter(f => !f.relativePath.includes('node_modules'))
      .filter(f => !f.relativePath.includes('.next'))
      .filter(f => !f.relativePath.includes('.d.ts'))
      .sort((a, b) => b.lines - a.lines)
      .slice(0, 5);

    return `Analyze this project and generate a Mermaid flowchart showing how the system works.

PROJECT: ${scannedData.targetName}
TOTAL FILES: ${scannedData.totalFiles}

FOLDER STRUCTURE:
${scannedData.folderTree || ''}

KEY FILES:
${keyFiles.map(f => f.relativePath).join('\n')}

Return ONLY Mermaid code. Example:
graph TD
    A([User Opens App]) --> B[Main Entry Loads]
    B --> C{Which Route?}
    C -->|Route 1| D[Component A]
    C -->|Route 2| E[Component B]
    D --> F[Fetch Data]
    F --> G([Display to User])`;
  }
}

// ── Main documentation prompt ──
function buildPrompt(scannedData) {
  const isFile = scannedData.scanType === 'file';

  if (isFile) {
    const file = scannedData.files[0];
    return `Read this code carefully and write documentation like the developer who wrote it.

FILE: ${file.relativePath}
LANGUAGE: ${file.extension}
LINES: ${file.lines}

CODE:
${file.content.split('\n').slice(0, 150).join('\n')}

Return EXACTLY this format:

@overview
[3-4 sentences: what this file does in plain words. Start with the filename. Say exactly what it handles and why it exists in this project.]
@end

@abstraction
[3-4 sentences: simple real world comparison that matches what this code actually does]
@end

@features
- [Feature name from code]: [3-4 sentences — what this feature does, how it is built in the code, what the user experiences, which functions or hooks handle it]
- [Feature name from code]: [3-4 sentences — what this feature does, how it is built in the code, what the user experiences, which functions or hooks handle it]
- [Feature name from code]: [3-4 sentences — what this feature does, how it is built in the code, what the user experiences, which functions or hooks handle it]
- [Feature name from code]: [3-4 sentences — what this feature does, how it is built in the code, what the user experiences, which functions or hooks handle it]
@end

@architecture
@pattern [from actual code]
@language ${file.extension}
@lines ${file.lines}
@complexity [low/medium/high]
@end

@modules
@module [group from code]
@desc [one sentence what this group does]
@end
@end

@dataflow
[4-5 steps — trace what actually happens in this file. Use real function and variable names you see in the code.]
@end

@stats
@lines ${file.lines}
@functions [count]
@components [count or none]
@hooks [count or none]
@end`;

  } else {
    const extensions = [...new Set(
      scannedData.files.map(f => f.extension).filter(Boolean)
    )].join(', ');

    const ctx = scannedData.projectContext;
    let contextBlock = '';

    if (ctx) {
      if (ctx.readme) contextBlock += `\nREADME:\n${ctx.readme}\n`;
      if (ctx.packageJson) contextBlock += `\nPACKAGE.JSON:\n${ctx.packageJson}\n`;
      if (ctx.requirements) contextBlock += `\nREQUIREMENTS:\n${ctx.requirements}\n`;
    }

    const keyFiles = collectKeyFiles(scannedData);
    if (keyFiles.length > 0) {
      contextBlock += '\n\nKEY FILES — read all of these carefully:\n';
      keyFiles.forEach(f => {
        contextBlock += `\n${'─'.repeat(50)}\n`;
        contextBlock += `FILE: ${f.relativePath} (${f.lines} lines)\n`;
        contextBlock += `${'─'.repeat(50)}\n`;
        contextBlock += f.content.split('\n').slice(0, 50).join('\n');
        contextBlock += '\n';
      });
    }

    const filesByFolder = {};
    scannedData.files.forEach(f => {
      const parts = f.relativePath.split(/[/\\]/);
      const folder = parts.length > 1 ? parts.slice(0, -1).join('/') : scannedData.targetName;
      if (!filesByFolder[folder]) filesByFolder[folder] = [];
      filesByFolder[folder].push(path.basename(f.relativePath));
    });

    const completeFileList = Object.entries(filesByFolder)
      .map(([folder, files]) => `${folder}/\n  ${files.join('\n  ')}`)
      .join('\n');

    return `Read this codebase and write documentation like the developer who built it — in plain human language.

PROJECT: ${scannedData.targetName}
TOTAL FILES: ${scannedData.totalFiles}
TOTAL LINES: ${scannedData.totalLines}
LANGUAGES: ${extensions}

FILE STRUCTURE:
${completeFileList}

FOLDER TREE:
${scannedData.folderTree || ''}
${contextBlock}

Return EXACTLY this format:

@overview
[4-5 sentences in plain human language. Use the real project name from index.html title or README. Say what it is, what it does, who uses it. No buzzwords.]
@end

@abstraction
[3-4 sentences: a simple real world comparison specific to this exact project]
@end

@features
- [Exact feature name from code]: [3-4 detailed sentences — what this feature does in this project, how it is implemented, which specific files and libraries handle it, and what the user actually sees or experiences. Be specific to this codebase.]
- [Exact feature name from code]: [3-4 detailed sentences — what this feature does in this project, how it is implemented, which specific files and libraries handle it, and what the user actually sees or experiences. Be specific to this codebase.]
- [Exact feature name from code]: [3-4 detailed sentences — what this feature does in this project, how it is implemented, which specific files and libraries handle it, and what the user actually sees or experiences. Be specific to this codebase.]
- [Exact feature name from code]: [3-4 detailed sentences — what this feature does in this project, how it is implemented, which specific files and libraries handle it, and what the user actually sees or experiences. Be specific to this codebase.]
- [Exact feature name from code]: [3-4 detailed sentences — what this feature does in this project, how it is implemented, which specific files and libraries handle it, and what the user actually sees or experiences. Be specific to this codebase.]
@end

@architecture
@pattern [from actual code]
@frontend [exact framework]
@backend [exact or None]
@database [exact or None]
@ai [exact or None]
@end

@dataflow
[5 steps — trace from index.html through real files. Use actual file names. Write like a recipe.]
Step 1 → Step 2 → Step 3 → Step 4 → Step 5
@end

@stats
@totalfiles ${scannedData.totalFiles}
@totallines ${scannedData.totalLines}
@languages ${extensions}
@end`;
  }
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`CodeAtlas Backend running on port ${PORT}`);
});