import { ScannedProject } from '../scanners/ProjectScanner';

export interface DocsResult {
  documentation: string;
  flowchart: string;
}

export class GeminiService {

  async generateDocs(scannedData: ScannedProject): Promise<DocsResult> {
    try {
      const response = await fetch('http://localhost:3000/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scannedData })
      });

      const data = await response.json() as any;

      if (data.error) {
        throw new Error(`Backend Error: ${data.error}`);
      }

      return {
        documentation: data.documentation || '',
        flowchart: data.flowchart || ''
      };

    } catch (error: any) {
      throw new Error(`CodeAtlas Backend Error: ${error.message}. Make sure backend is running!`);
    }
  }
}
