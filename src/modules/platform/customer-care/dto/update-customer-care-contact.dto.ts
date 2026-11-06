import { PartialType } from '@nestjs/mapped-types';
import { CreateCustomerCareContactDto } from './create-customer-care-contact.dto';

export class UpdateCustomerCareContactDto extends PartialType(
  CreateCustomerCareContactDto,
) {}
