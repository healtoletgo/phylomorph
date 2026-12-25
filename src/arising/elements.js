// The small pieces of the page that the messages and the field at their foot are made of.

export function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function action(label, run, className = '') {
  const button = element('button', className, label);
  button.type = 'button';
  if (run) button.addEventListener('click', run);
  return button;
}

export function svgIcon(path) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const line = document.createElementNS(svg.namespaceURI, 'path');
  line.setAttribute('d', path);
  svg.append(line);
  return svg;
}

export function iconButton(label, path, run) {
  const button = action('', run);
  button.setAttribute('aria-label', label);
  button.append(svgIcon(path));
  return button;
}

export function chip(path, removeLabel, remove) {
  const node = element('div', 'thought-chip');
  const label = element('span');
  const clear = iconButton(removeLabel, 'M6 6l12 12M6 18 18 6', remove);
  node.append(svgIcon(path), label, clear);
  return {
    node,
    clear,
    show(text) {
      node.hidden = !text;
      label.textContent = text ?? '';
      label.title = label.textContent;
    },
  };
}
