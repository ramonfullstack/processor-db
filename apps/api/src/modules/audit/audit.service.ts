import { Injectable } from '@nestjs/common';
import { AuditEntry } from '@dbpm/shared/domain';

@Injectable()
export class AuditService {
  private readonly entries: AuditEntry[] = [];

  record(entry: AuditEntry) {
    this.entries.unshift(entry);
    return entry;
  }

  listRecent() {
    return this.entries;
  }
}
