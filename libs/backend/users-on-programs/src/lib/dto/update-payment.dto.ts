import { OmitType, PartialType } from '@nestjs/swagger';
import { RecordPaymentDto } from './record-payment.dto';

export class UpdatePaymentDto extends PartialType(OmitType(RecordPaymentDto, ['stage'] as const)) {}
