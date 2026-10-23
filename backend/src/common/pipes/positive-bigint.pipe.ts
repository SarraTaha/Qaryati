import {
  BadRequestException,
  Injectable,
  type PipeTransform,
} from '@nestjs/common';

@Injectable()
export class PositiveBigIntPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (
      !/^[1-9]\d*$/.test(value) ||
      value.length > 19 ||
      (value.length === 19 && value > '9223372036854775807')
    ) {
      throw new BadRequestException('id must be a valid positive bigint');
    }
    return value;
  }
}
