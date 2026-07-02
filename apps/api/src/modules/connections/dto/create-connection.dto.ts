import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ConnectionPermission,
  ConnectionTransport,
  CreateConnectionInput,
  DatabaseEngine,
  SshConnectionInput,
} from '@dbpm/shared/domain';

class SslInputDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsBoolean()
  rejectUnauthorized?: boolean;

  @IsOptional()
  @IsString()
  caCert?: string;
}

class SshInputDto implements SshConnectionInput {
  @IsString()
  @IsNotEmpty()
  bastionHost!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  bastionPort!: number;

  @IsString()
  @IsNotEmpty()
  bastionUser!: string;

  @IsIn(['key', 'password'])
  authMethod!: 'key' | 'password';

  @IsOptional()
  @IsString()
  privateKey?: string;

  @IsOptional()
  @IsString()
  passphrase?: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(65535)
  localBindPort?: number;
}

export class CreateConnectionDto implements CreateConnectionInput {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEnum(DatabaseEngine)
  engine!: DatabaseEngine;

  @IsString()
  @IsNotEmpty()
  host!: string;

  @IsInt()
  @Min(1)
  @Max(65535)
  port!: number;

  @IsString()
  @IsNotEmpty()
  database!: string;

  @IsString()
  @IsNotEmpty()
  username!: string;

  @IsOptional()
  @IsString()
  password?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SslInputDto)
  ssl?: SslInputDto;

  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(ConnectionPermission, { each: true })
  permissions!: ConnectionPermission[];

  @IsEnum(ConnectionTransport)
  transport!: ConnectionTransport;

  @IsOptional()
  @ValidateNested()
  @Type(() => SshInputDto)
  ssh?: SshInputDto;
}
