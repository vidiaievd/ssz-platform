import { Module } from '@nestjs/common';
import { AtomAddressBook } from './atom-address.book.js';
import { AtomAddressChangedConsumer } from './atom-address-changed.consumer.js';

@Module({
  providers: [AtomAddressBook, AtomAddressChangedConsumer],
  exports: [AtomAddressBook],
})
export class GrammarAtomsModule {}
