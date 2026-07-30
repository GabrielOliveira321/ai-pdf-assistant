import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AiController } from './controller/ia.controller';
import { AiService } from './service/ai.service';

@Module({
  imports: [],
  controllers: [AppController, AiController],
  providers: [AppService, AiService],
})
export class AppModule {}
