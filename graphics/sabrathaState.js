const economy = new URLSearchParams(globalThis.location?.search).get('economy');
export const sabrathaState = ['crisis', 'recovery'].includes(economy) ? economy : 'prosperous';

export const accounts = {
  prosperous: {
    name: 'Sabratha · Full sail',
    notice:
      'Darian’s family borrowed against the ships. The next payment falls due with the wages. Pay the guards to hold the warehouses and the crews will stop loading. Elena can release harbour fees if her grain sails first.',
    choices: [
      ['Pay guards first · Crews strike', 'crisis'],
      ['Give Elena the first berth · Pay one crew', 'recovery'],
    ],
  },
  crisis: {
    name: 'Sabratha · Unpaid crews',
    notice:
      'The guards hold the warehouses. The crews have walked out. Creditors can seize the ships for Valerius. Elena offers enough harbour fees for one crew if her grain gets the first crossing.',
    choices: [['Accept Elena’s terms · Restart grain shipments', 'recovery']],
  },
  recovery: {
    name: 'Sabratha · Grain first',
    notice:
      'Elena controls the first berth. One crew has returned and the watch guards the remaining cargo. Sell the grain and use the proceeds to pay the other crews.',
    choices: [['Settle the remaining wages · Reopen trade', 'prosperous']],
  },
};
