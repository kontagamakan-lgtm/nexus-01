/**
 * Canal IPC de sélection des pièces jointes du chat.
 * Le renderer ne transmet que le type demandé ; les chemins viennent du dialogue natif.
 */
const chatAttachments = require('./chat-attachments.cjs');

function registerChatAttachment({ handle, dialog }) {
  handle('chat:pick-attachment', async (payload) => {
    const kind = payload?.kind === 'folder' ? 'folder' : 'file';
    const picked = await dialog.showOpenDialog({
      title: kind === 'folder' ? 'Joindre un dossier' : 'Joindre un fichier ou un logiciel',
      buttonLabel: 'Joindre',
      properties: kind === 'folder' ? ['openDirectory', 'multiSelections'] : ['openFile', 'multiSelections'],
    });
    if (picked.canceled || !Array.isArray(picked.filePaths) || picked.filePaths.length === 0) {
      return { canceled: true, attachments: [] };
    }
    return { canceled: false, attachments: chatAttachments.prepareAndRegister(picked.filePaths) };
  });
  handle('chat:drop-attachments', (payload) => {
    const paths = Array.isArray(payload?.paths)
      ? payload.paths.filter((item) => typeof item === 'string' && item.trim().length > 0 && item.length <= 3000)
      : [];
    if (paths.length === 0) return { canceled: true, attachments: [] };
    return { canceled: false, attachments: chatAttachments.prepareAndRegister(paths) };
  });
}

module.exports = { registerChatAttachment, chatAttachments };
