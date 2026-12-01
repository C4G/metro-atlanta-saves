import { PartialType } from '@nestjs/swagger';
import { RecordPaymentDto } from './record-payment.dto';

export class UpdatePaymentDto extends PartialType(RecordPaymentDto) {}
