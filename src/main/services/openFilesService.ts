import { resolve } from 'node:path'

import { isSupportedAudioFile } from './scanService'

// ========================================
// MỞ FILE BẰNG APP
// Windows truyền file được double-click / "Open with" qua tham số dòng lệnh.
// ========================================

// argv[0] là chương trình. Các phần còn lại có thể là cờ của Chromium ("--..."), đường dẫn app lúc
// chạy dev (".") ... → chỉ giữ thứ có đuôi file nhạc. File có thật hay không để bước import kiểm tra.
export function extractAudioArgs(argv: readonly string[], workingDirectory: string): string[] {
  return argv
    .slice(1)
    .filter((argument) => !argument.startsWith('-') && isSupportedAudioFile(argument))
    .map((argument) => resolve(workingDirectory, argument))
}
