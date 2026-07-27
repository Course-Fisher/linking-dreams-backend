import { applyDecorators } from '@nestjs/common';
import { IsUrl, ValidateIf } from 'class-validator';

export function IsUrlOrEmpty() {
  return applyDecorators(
    ValidateIf((_, value) => value !== undefined && value !== ''),
    IsUrl(),
  );
}
