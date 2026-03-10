import * as fs from 'fs';
import * as path from 'path';
import { ScannedProject } from '../scanners/ProjectScanner';

export class CAFileGenerator {
  private rootPath: string;

  constructor(rootPath: string) {
    this.rootPath = rootPath;
  }

  private ensureDocsFolder(): string {
    const docsFolder = path.join(this.rootPath, 'documentation');
    if (!fs.existsSync(docsFolder)) {
      fs.mkdirSync(docsFolder, { recursive: true });
    }
    return docsFolder;
  }

  // Word wrap at 80 characters — clean readable lines
  private wrapText(text: string, maxLength: number = 80): string {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if ((currentLine + ' ' + word).trim().length <= maxLength) {
        currentLine = (currentLine + ' ' + word).trim();
      } else {
        if (currentLine) {
          lines.push(currentLine);
        }
        currentLine = word;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
    return lines.join('\n');
  }

  // Format entire documentation with proper line wrapping
  private formatDocumentation(documentation: string): string {
    return documentation
      .split('\n')
      .map(line => {
        if (line.trim() === '') {
          return '';
        }
        if (line.trim().startsWith('@')) {
          return line;
        }
        if (line.trim().startsWith('-')) {
          const content = line.trim().slice(2);
          const wrapped = this.wrapText(content, 78);
          return wrapped
            .split('\n')
            .map((l, i) => i === 0 ? `- ${l}` : `  ${l}`)
            .join('\n');
        }
        return this.wrapText(line.trim(), 80);
      })
      .join('\n');
  }

  // Clean flowchart — remove markdown backticks if AI adds them
  private cleanFlowchart(flowchart: string): string {
    return flowchart
      .replace(/```mermaid/g, '')
      .replace(/```/g, '')
      .trim();
  }

  async writeFullProjectDoc(
    documentation: string,
    scannedData: ScannedProject,
    flowchart?: string
  ): Promise<void> {
    const docsFolder = this.ensureDocsFolder();
    const projectName = path.basename(this.rootPath);
    const content = this.buildCAContent(documentation, scannedData, 'project', flowchart);
    const outputPath = path.join(docsFolder, `${projectName}.ca`);
    fs.writeFileSync(outputPath, content, 'utf-8');
  }

  async writeSpecificDoc(
    documentation: string,
    scannedData: ScannedProject,
    targetPath: string,
    flowchart?: string
  ): Promise<void> {
    const docsFolder = this.ensureDocsFolder();
    const targetName = path.basename(targetPath, path.extname(targetPath));
    const content = this.buildCAContent(documentation, scannedData, 'file', flowchart);
    const outputPath = path.join(docsFolder, `${targetName}.ca`);
    fs.writeFileSync(outputPath, content, 'utf-8');
  }

  private buildCAContent(
    documentation: string,
    scannedData: ScannedProject,
    type: string,
    flowchart?: string
  ): string {
    const now = new Date().toISOString();
    const formattedDocs = this.formatDocumentation(documentation);
    const flowchartSection = flowchart
      ? `\n@flowchart\n${this.cleanFlowchart(flowchart)}\n@end\n`
      : '';

    if (type === 'file') {
      return `@codeatlas v2.1
@generated ${now}
@type file
@file ${scannedData.targetName}
@language ${scannedData.files[0]?.extension || 'unknown'}
@lines ${scannedData.totalLines}

${formattedDocs}
${flowchartSection}`;
    } else {
      return `@codeatlas v2.1
@generated ${now}
@type project
@project ${scannedData.targetName}
@files ${scannedData.totalFiles}
@lines ${scannedData.totalLines}

${formattedDocs}
${flowchartSection}`;
    }
  }
}