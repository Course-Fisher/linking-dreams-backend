import { IsUrlOrEmpty } from '@decorators/is-url-or-empty.decorator';

export class SocialLinksDto {
  @IsUrlOrEmpty()
  facebook?: string;

  @IsUrlOrEmpty()
  twitter?: string;

  @IsUrlOrEmpty()
  instagram?: string;

  @IsUrlOrEmpty()
  linkedin?: string;

  @IsUrlOrEmpty()
  youtube?: string;
}
