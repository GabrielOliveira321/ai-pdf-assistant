import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import Groq from 'groq-sdk';
import { PDFParse } from 'pdf-parse';

@Injectable()
export class AiService {
  private pdfText: string | null = null;
  private fileName: string | null = null;
  private totalPages: number = 0;

  private groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
  });

  async processPdf(fileBuffer: Buffer, originalName?: string) {
    if (!process.env.GROQ_API_KEY) {
      throw new BadRequestException(
        'GROQ_API_KEY nao configurada no backend.',
      );
    }

    try {
      const parser = new PDFParse({ data: fileBuffer });
      const textResult = await parser.getText();
      parser.destroy();

      if (!textResult.text || textResult.text.trim().length === 0) {
        throw new BadRequestException(
          'Nao foi possivel extrair texto do PDF enviado.',
        );
      }

      this.pdfText = textResult.text;
      this.totalPages = textResult.total;
      this.fileName = originalName ?? 'documento.pdf';

      return {
        status: 'PDF processado e indexado com sucesso!',
        fileName: this.fileName,
        totalChunks: Math.ceil(this.pdfText.length / 1000),
        totalPages: this.totalPages,
      };
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }

      console.error('Erro ao processar PDF:', error);
      throw new InternalServerErrorException(
        'Falha ao processar o PDF no servidor.',
      );
    }
  }

  async askQuestion(question: string) {
    if (!question || question.trim().length === 0) {
      throw new BadRequestException('A pergunta não pode estar vazia.');
    }

    if (!this.pdfText) {
      throw new BadRequestException(
        'Nenhum PDF foi carregado. Por favor, faça upload de um PDF primeiro.',
      );
    }

    try {
      const maxContextChars = 100_000;
      const context =
        this.pdfText.length > maxContextChars
          ? this.pdfText.slice(0, maxContextChars) + '\n\n[...texto truncado por exceder o limite...]'
          : this.pdfText;

      const response = await this.groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        temperature: 0,
        messages: [
          {
            role: 'system',
            content: `Você é um assistente especializado em analisar documentos PDF.
Responda à pergunta baseando-se APENAS no seguinte contexto extraído do PDF.
Se a informação não estiver no contexto, diga que não encontrou essa informação no documento.
Seja preciso e cite partes relevantes quando possível.

Contexto do PDF:
${context}`,
          },
          {
            role: 'user',
            content: question,
          },
        ],
      });

      const answer =
        response.choices[0]?.message?.content ?? 'Não foi possível gerar uma resposta.';

      return { answer };
    } catch (error) {
      console.error('Erro ao processar pergunta:', error);
      throw new InternalServerErrorException(
        'Erro ao processar sua pergunta. Tente novamente.',
      );
    }
  }

  getStatus() {
    return {
      hasDocument: this.pdfText !== null,
      fileName: this.fileName,
    };
  }

  clearDocument() {
    this.pdfText = null;
    this.fileName = null;
    this.totalPages = 0;
    return { status: 'Documento removido com sucesso.' };
  }
}