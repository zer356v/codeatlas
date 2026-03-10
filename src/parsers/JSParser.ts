import * as fs from 'fs';
import * as path from 'path';

export interface ParsedFunction {
  name: string;
  parameters: string[];
  lineNumber: number;
}

export interface ParsedFile {
  filePath: string;
  functions: ParsedFunction[];
  imports: string[];
  exports: string[];
  totalLines: number;
}

export class JSParser {
  parseFile(filePath: string): ParsedFile {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');

    return {
      filePath,
      functions: this.extractFunctions(lines),
      imports: this.extractImports(lines),
      exports: this.extractExports(lines),
      totalLines: lines.length
    };
  }

  private extractFunctions(lines: string[]): ParsedFunction[] {
    const functions: ParsedFunction[] = [];
    const funcRegex = /(?:function\s+(\w+)|const\s+(\w+)\s*=\s*(?:async\s*)?\(|(\w+)\s*\(.*\)\s*\{)/;

    lines.forEach((line, index) => {
      const match = line.match(funcRegex);
      if (match) {
        const name = match[1] || match[2] || match[3];
        if (name && !['if', 'for', 'while', 'switch'].includes(name)) {
          functions.push({
            name,
            parameters: this.extractParams(line),
            lineNumber: index + 1
          });
        }
      }
    });

    return functions;
  }

  private extractParams(line: string): string[] {
    const match = line.match(/\(([^)]*)\)/);
    if (!match || !match[1].trim()) return [];
    return match[1].split(',').map(p => p.trim()).filter(Boolean);
  }

  private extractImports(lines: string[]): string[] {
    return lines
      .filter(line => line.trim().startsWith('import'))
      .map(line => line.trim());
  }

  private extractExports(lines: string[]): string[] {
    return lines
      .filter(line => line.trim().startsWith('export'))
      .map(line => line.trim());
  }
}