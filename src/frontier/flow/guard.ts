import type { FrontierContext } from '../types';
import type { HouseholdOrder } from '../../sim/household';

type Answer = [string, string, string, HouseholdOrder['action']?];

export function speakToGuard(
  ctx: FrontierContext,
  topic: 'day-pay' | 'day-accept' | 'day-learn',
  choose: (action: HouseholdOrder['action']) => void,
) {
  if (ctx.decisionFrozen) return;
  const officer = topic !== 'day-learn';
  const paying = topic === 'day-pay';
  const dialog = document.createElement('dialog');
  dialog.className = 'ard-choice ard-guard';
  dialog.setAttribute('aria-labelledby', 'ard-question');
  const question = document.createElement('div');
  question.className = 'ard-caption';
  question.id = 'ard-question';
  question.setAttribute('aria-live', 'polite');
  question.dataset.speaker = officer ? 'Officer' : 'Guard · Prison road';
  question.textContent = paying
    ? 'Ten gold and I’ll leave your kitchen alone. Or clear Ardea’s gate and keep your gold.'
    : officer
      ? 'Clear the wagon at Ardea’s gate and your mother passes. Ten gold saves the kitchen.'
      : 'You were with the man on the cart. What do you want?';
  dialog.append(question);
  const answers: Answer[] = paying
    ? [
        [
          '“Leave our kitchen alone.”',
          'Pay 10 gold',
          ctx.sim.year.household?.day?.street?.free ? 'Helena stays. Marcus is free.' : 'Helena stays. Marcus is still in custody.',
          'day-pay',
        ],
        [
          '“I’ll move the wagon.”',
          'Keep your wages and get Mum out',
          'Lose the kitchen and Livia’s next job.',
          'day-pass',
        ],
        ['“I need time.”', 'Step away', 'You can come back.'],
      ]
    : officer
      ? [
          [
            '“Let Mum through.”',
            'Push the supply wagon',
            'Park it on the mark. Mum and the army get through. You lose the kitchen.',
            'day-accept',
          ],
          [
            '“I’ll get the gold.”',
            'Work for Livia, the fish seller',
            'Pay 10 gold to keep the kitchen.',
            'day-bargain',
          ],
          ['“Give me a moment.”', 'Step away', 'You can come back.'],
        ]
      : [
          ['“Where’s Marcus?”', 'Ask where they took him', 'Find the transfer list.', 'day-learn'],
          ['“Can I get him out?”', 'Ask the price of his release', 'Keep talking.'],
          ['“Forget it.”', 'Step away', 'You can come back.'],
        ];
  const buttons = answers.map(([line, action, result, key], i) => {
    const button = document.createElement('button');
    button.innerHTML =
      '<strong>' + line + '</strong><span>' + action + '</span><small>' + result + '</small>';
    const path =
      i === 2
        ? 'M10 5L3 12l7 7M3 12h11a6 6 0 0 1 6 6'
        : key === 'day-bargain' || key === 'day-pay'
          ? 'M2 11L12 2l10 9M5 9v12h14V9M10 21v-7h4v7'
          : !key
            ? 'M10 14a6 6 0 1 1 4 0L7 21H3v-4l7-7M16 7h1'
            : 'M3 6h17l-2 9H5L3 3H1 M8 19a1 1 0 1 1-2 0a1 1 0 1 1 2 0 M19 19a1 1 0 1 1-2 0a1 1 0 1 1 2 0';
    button.insertAdjacentHTML(
      'afterbegin',
      '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg></i>',
    );
    button.onclick = () => {
      if (!officer && i === 1) {
        question.textContent =
          'Get the prison list. Reseal the weapons crate and pay me two gold. Then Marcus walks.';
        button.disabled = true;
        buttons[0].focus();
        return;
      }
      dialog.close();
      dialog.remove();
      ctx.decisionFrozen = false;
      if (key) choose(key);
    };
    dialog.append(button);
    return button;
  });
  const hint = document.createElement('footer');
  hint.textContent = '← → Choose　 Enter Confirm　 Esc Leave';
  dialog.append(hint);
  dialog.oncancel = (e) => {
    e.preventDefault();
    buttons[2].click();
  };
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    if (e.repeat && e.key === 'Enter') e.preventDefault();
    if (!e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const enabled = buttons.filter((b) => !b.disabled);
    const index = enabled.findIndex((b) => b === document.activeElement);
    enabled[
      (index + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1) + enabled.length) %
        enabled.length
    ].focus();
  };
  ctx.decisionFrozen = true;
  document.body.append(dialog);
  dialog.showModal();
}
