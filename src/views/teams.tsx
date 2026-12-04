import { teamClass } from '../teams';

/** 전 구단과 현 구단을 각자의 구단 색 칸으로 나눠 보여준다. */
export function Teams({ from, to }: { from: string; to: string }) {
  return (
    <span class="teams">
      <span class={`team ${teamClass(from)}`}>
        <small>전 구단</small>
        <b>{from}</b>
      </span>
      <span class={`team ${teamClass(to)}`}>
        <small>현 구단</small>
        <b>{to}</b>
      </span>
    </span>
  );
}
