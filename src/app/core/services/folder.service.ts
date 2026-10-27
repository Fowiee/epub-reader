import { Injectable, inject } from '@angular/core';
import { DatabaseService } from './database.service';
import { Folder } from '../models/database.model';

@Injectable({ providedIn: 'root' })
export class FolderService {
  private dbService = inject(DatabaseService);

  getAll(): Promise<Folder[]> {
    return this.dbService.run(async (db) => {
      const res = await db.query(
        `SELECT f.id, f.name, f.created_at, COUNT(b.id) AS book_count
         FROM folders f
         LEFT JOIN books b ON b.folder_id = f.id
         GROUP BY f.id
         ORDER BY f.name COLLATE NOCASE;`
      );
      return (res.values ?? []).map((r) => ({
        id: r.id,
        name: r.name,
        createdAt: r.created_at,
        bookCount: r.book_count,
      }));
    });
  }

  async create(name: string): Promise<number> {
    const id = await this.dbService.run(async (db) => {
      const res = await db.run(
        'INSERT INTO folders (name, created_at) VALUES (?, ?);',
        [name, Date.now()]
      );
      return res.changes?.lastId as number;
    });
    await this.dbService.saveToStore();
    return id;
  }

  async delete(folderId: number): Promise<void> {
    await this.dbService.run(async (db) => {
      // Los libros vuelven a la biblioteca, no se borran
      await db.run('UPDATE books SET folder_id = NULL WHERE folder_id = ?;', [folderId]);
      await db.run('DELETE FROM folders WHERE id = ?;', [folderId]);
    });
    await this.dbService.saveToStore();
  }

  /** folderId = null → sacar de la carpeta */
  async moveBooks(bookIds: number[], folderId: number | null): Promise<void> {
    if (bookIds.length === 0) return;
    const placeholders = bookIds.map(() => '?').join(',');
    await this.dbService.run((db) =>
      db.run(`UPDATE books SET folder_id = ? WHERE id IN (${placeholders});`, [folderId, ...bookIds])
    );
    await this.dbService.saveToStore();
  }
}