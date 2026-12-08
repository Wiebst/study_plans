import { Module } from '@nestjs/common';
import { ElementsController, PlansController } from './plans.controller';
import { PlansService } from './plans.service';
import { XlsxService } from './xlsx.service';

@Module({
  controllers: [PlansController, ElementsController],
  providers: [PlansService, XlsxService],
})
export class PlansModule {}
