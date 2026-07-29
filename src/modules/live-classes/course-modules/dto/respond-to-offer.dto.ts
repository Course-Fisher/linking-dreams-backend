import { IsOptional, IsString } from 'class-validator';

export class RespondToOfferDto {
  @IsOptional()
  @IsString()
  choiceId?: string;
}
