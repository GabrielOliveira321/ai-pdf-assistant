import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { AiService } from '../service/ai.service';

type UploadedPdf = {
  buffer: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
};

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) { }

  @Post('upload')
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'pdf', maxCount: 1 },
    ]),
  )
  async uploadPdf(@UploadedFiles() files: { file?: UploadedPdf[]; pdf?: UploadedPdf[] },) {
    const file = files?.file?.[0] ?? files?.pdf?.[0];

    if (!file) {
      throw new BadRequestException(
        'Envie o PDF no campo "file" (ou "pdf") via multipart/form-data.',
      );
    }

    const maxSize = 10 * 1024 * 1024;
    if ((file.size ?? 0) > maxSize) {
      throw new BadRequestException('Arquivo maior que 10MB.');
    }

    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfName = (file.originalname ?? '').toLowerCase().endsWith('.pdf');
    if (!isPdfMime && !isPdfName) {
      throw new BadRequestException('Arquivo invalido. Envie um PDF.');
    }

    return this.aiService.processPdf(file.buffer, file.originalname);
  }

  @Post('ask')
  async askQuestion(@Body('question') question: string) {
    return this.aiService.askQuestion(question);
  }

  @Get('status')
  getStatus() {
    return this.aiService.getStatus();
  }

  @Delete('clear')
  clearDocument() {
    return this.aiService.clearDocument();
  }
}