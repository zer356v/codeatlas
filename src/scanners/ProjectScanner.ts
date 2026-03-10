import * as fs from 'fs';
import * as path from 'path';

export interface FileData {
  filePath: string;
  relativePath: string;
  content: string;
  lines: number;
  extension: string;
}

export interface ProjectContext {
  readme: string;
  packageJson: string;
  requirements: string;
  mainDependencies: string;
  projectDescription: string;
}

export interface ScannedProject {
  rootPath: string;
  totalFiles: number;
  totalLines: number;
  files: FileData[];
  folderTree: string;
  scanType: 'full' | 'file' | 'folder';
  targetName: string;
  projectContext?: ProjectContext;
}

const SKIP_FOLDERS = [
  'node_modules', '.git', 'out', 'dist',
  'build', '.vscode', 'coverage', '__pycache__',
  '.next', '.nuxt', 'venv', 'env', 'chunks', 
  'cache', 'ssr', '.turbo', 'logs'
];

const ALLOWED_EXTENSIONS = [
  '.ts', '.tsx', '.js', '.jsx',
  '.json', '.html', '.css', '.md',
  '.py', '.java', '.go', '.php'
];

export class ProjectScanner {
  private rootPath: string;

  constructor(rootPath: string) {
    this.rootPath = rootPath;
  }

  async scanAll(): Promise<ScannedProject> {
    const stat = fs.statSync(this.rootPath);

    // Single file scan
    if (stat.isFile()) {
      return this.scanSingleFile(this.rootPath);
    }

    // Folder scan
    const files: FileData[] = [];
    this.walkDir(this.rootPath, files);
    const totalLines = files.reduce((sum, f) => sum + f.lines, 0);
    const folderTree = this.buildTree(this.rootPath, 0);
    const projectContext = this.extractProjectContext();

    return {
      rootPath: this.rootPath,
      totalFiles: files.length,
      totalLines,
      files,
      folderTree,
      scanType: 'folder',
      targetName: path.basename(this.rootPath),
      projectContext
    };
  }

  private extractProjectContext(): ProjectContext {
    let readme = '';
    let packageJson = '';
    let requirements = '';
    let mainDependencies = '';
    let projectDescription = '';

    // Read README.md
    const readmePaths = ['README.md', 'readme.md', 'Readme.md'];
    for (const readmePath of readmePaths) {
      const fullPath = path.join(this.rootPath, readmePath);
      if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath, 'utf-8');
        // Only first 30 lines of README
        readme = content.split('\n').slice(0, 30).join('\n');
        break;
      }
    }

    // Read package.json
    const packagePath = path.join(this.rootPath, 'package.json');
    if (fs.existsSync(packagePath)) {
      try {
        const content = fs.readFileSync(packagePath, 'utf-8');
        const pkg = JSON.parse(content);
        projectDescription = pkg.description || '';
        const deps = Object.keys(pkg.dependencies || {});
        const devDeps = Object.keys(pkg.devDependencies || {});
        mainDependencies = [...deps, ...devDeps].slice(0, 20).join(', ');
        packageJson = `name: ${pkg.name}\ndescription: ${pkg.description || 'none'}\ndependencies: ${mainDependencies}`;
      } catch {}
    }

    // Read requirements.txt
    const requirementsPath = path.join(this.rootPath, 'requirements.txt');
    if (fs.existsSync(requirementsPath)) {
      const content = fs.readFileSync(requirementsPath, 'utf-8');
      requirements = content.split('\n').slice(0, 20).join('\n');
      if (!mainDependencies) {
        mainDependencies = requirements;
      }
    }

    return {
      readme,
      packageJson,
      requirements,
      mainDependencies,
      projectDescription
    };
  }

  private scanSingleFile(filePath: string): ScannedProject {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n').length;
    const ext = path.extname(filePath);
    const fileName = path.basename(filePath);

    const fileData: FileData = {
      filePath,
      relativePath: fileName,
      content,
      lines,
      extension: ext
    };

    return {
      rootPath: path.dirname(filePath),
      totalFiles: 1,
      totalLines: lines,
      files: [fileData],
      folderTree: `📄 ${fileName}`,
      scanType: 'file',
      targetName: path.basename(filePath, ext)
    };
  }

  private walkDir(dirPath: string, files: FileData[]) {
    const entries = fs.readdirSync(dirPath);
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        if (!SKIP_FOLDERS.includes(entry)) {
          this.walkDir(fullPath, files);
        }
      } else {
        const ext = path.extname(entry);
        if (ALLOWED_EXTENSIONS.includes(ext)) {
          const content = fs.readFileSync(fullPath, 'utf-8');
          const lines = content.split('\n').length;
          files.push({
            filePath: fullPath,
            relativePath: path.relative(this.rootPath, fullPath),
            content,
            lines,
            extension: ext
          });
        }
      }
    }
  }

  private buildTree(dirPath: string, depth: number): string {
    let tree = '';
    const indent = '  '.repeat(depth);
    const entries = fs.readdirSync(dirPath);
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        if (!SKIP_FOLDERS.includes(entry)) {
          tree += `${indent}📁 ${entry}\n`;
          tree += this.buildTree(fullPath, depth + 1);
        }
      } else {
        const ext = path.extname(entry);
        if (ALLOWED_EXTENSIONS.includes(ext)) {
          tree += `${indent}📄 ${entry}\n`;
        }
      }
    }
    return tree;
  }
}
