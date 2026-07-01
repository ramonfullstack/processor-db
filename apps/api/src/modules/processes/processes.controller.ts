import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { KillProcessInput } from '@dbpm/shared/domain';
import { ProcessesService } from './processes.service';

@Controller('processes')
export class ProcessesController {
  constructor(private readonly processesService: ProcessesService) {}

  @Get()
  listProcesses(@Query('connectionId') connectionId?: string) {
    return this.processesService.listProcesses(connectionId);
  }

  @Post(':connectionId/:processId/kill')
  killProcess(
    @Param('connectionId') connectionId: string,
    @Param('processId') processId: string,
    @Body() input: Omit<KillProcessInput, 'connectionId' | 'processId'>,
  ) {
    return this.processesService.killProcess({
      ...input,
      connectionId,
      processId,
    });
  }
}
