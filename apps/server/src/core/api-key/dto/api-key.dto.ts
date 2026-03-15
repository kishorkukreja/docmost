import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsDateString,
} from 'class-validator';

export class CreateApiKeyDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}

export class UpdateApiKeyDto {
  @IsNotEmpty()
  @IsUUID()
  apiKeyId: string;

  @IsNotEmpty()
  @IsString()
  name: string;
}

export class RevokeApiKeyDto {
  @IsNotEmpty()
  @IsUUID()
  apiKeyId: string;
}

export class ListApiKeysDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  adminView?: boolean;
}
