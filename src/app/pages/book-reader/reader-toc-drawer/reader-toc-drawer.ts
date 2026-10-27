import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { DrawerModule } from 'primeng/drawer';
import { NavItem } from 'epubjs';
import { Bookmark } from '../../../core/models/database.model';

@Component({
  selector: 'app-reader-toc-drawer',
  standalone: true,
  imports: [DrawerModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './reader-toc-drawer.html',
})
export class ReaderTocDrawer {
  readonly open = model(false);
  readonly toc = input<NavItem[]>([]);
  readonly bookmarks = input<Bookmark[]>([]);

  readonly tocItemSelected = output<NavItem>();
  readonly bookmarkSelected = output<Bookmark>();
}