import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ConnectionsService } from './connections.service';
import { CreateConnectionDto } from './dto/create-connection.dto';

@Controller('connections')
export class ConnectionsController {
  constructor(private readonly connectionsService: ConnectionsService) {}

  @Get()
  list() {
    return this.connectionsService.listPublicConnections();
  }

  @Post()
  create(@Body() dto: CreateConnectionDto) {
    return this.connectionsService.createConnection(dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: CreateConnectionDto) {
    return this.connectionsService.updateConnection(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string): void {
    this.connectionsService.deleteConnection(id);
  }

  @Post(':id/test')
  @HttpCode(200)
  test(@Param('id') id: string) {
    return this.connectionsService.testConnection(id);
  }
}
