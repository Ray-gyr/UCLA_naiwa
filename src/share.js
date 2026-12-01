// 分享：系统分享面板（带图）→ 剪贴板 → 下载；外加 X / 微博 / Facebook 链接分享

export const isWeChat = /MicroMessenger/i.test(navigator.userAgent);
export const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export function shareUrl(fortune) {
  const u = new URL(location.origin + location.pathname);
  if (fortune) u.searchParams.set('sign', fortune.id);
  return u.toString();
}

export function shareText(fortune) {
  return `我在 UCLA 奶蛙神社抽到了${fortune.title}：${fortune.text} 你也来抽一签 👉`;
}

export function fileName(fortune) {
  return `奶蛙签-${fortune.name || 'naiwa'}.png`;
}

// 返回实际走的是哪条路，方便 UI 提示
// 注意：调用前 blob 就要准备好，Safari 要求 navigator.share 紧跟在点击之后
export async function shareCard(fortune, blob) {
  const url = shareUrl(fortune);
  const text = shareText(fortune);
  const file = blob ? new File([blob], fileName(fortune), { type: 'image/png' }) : null;

  if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'UCLA 奶蛙神社', text: `${text} ${url}` });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }

  // 只有手机上才退回「只分享链接」；电脑上系统分享不带图意义不大，直接复制图片
  if (isMobile && navigator.share) {
    try {
      await navigator.share({ title: 'UCLA 奶蛙神社', text, url });
      return 'shared-link';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancelled';
    }
  }

  if (blob && navigator.clipboard && window.ClipboardItem) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'image/png': blob,
          'text/plain': new Blob([`${text} ${url}`], { type: 'text/plain' }),
        }),
      ]);
      return 'copied-image';
    } catch {
      // 有些浏览器不支持同时写图片和文字，只写图片再试一次
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        return 'copied-image';
      } catch {}
    }
  }

  if (await copyText(`${text} ${url}`)) return 'copied-text';
  if (blob) {
    downloadBlob(blob, fileName(fortune));
    return 'downloaded';
  }
  return 'failed';
}

export async function copyText(str) {
  try {
    await navigator.clipboard.writeText(str);
    return true;
  } catch {
    // 老浏览器兜底
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    ta.remove();
    return ok;
  }
}

export function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export function platformLinks(fortune) {
  const url = encodeURIComponent(shareUrl(fortune));
  const text = encodeURIComponent(shareText(fortune));
  return {
    x: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
    weibo: `https://service.weibo.com/share/share.php?url=${url}&title=${text}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
  };
}
