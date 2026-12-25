import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlantUml } from './plantumlParser';
import { renderPlantUml } from './plantumlSvgRenderer';
import { tokenizePlantUmlLine } from './plantumlHighlighter';
import { DIAGRAM_TEMPLATES } from './plantumlTemplates';

test('parses and renders every starter template cleanly without warnings', () => {
  for (const tpl of DIAGRAM_TEMPLATES) {
    const parsed = parsePlantUml(tpl.code);
    assert.equal(parsed.ast.kind, tpl.kind, `template ${tpl.id} kind mismatch`);
    assert.equal(
      parsed.diagnostics.length,
      0,
      `template ${tpl.id} produced unexpected diagnostics: ${JSON.stringify(parsed.diagnostics)}`
    );

    const rendered = renderPlantUml(tpl.code, { themeId: 'clean' });
    assert.ok(rendered.svg.includes('<svg'), `template ${tpl.id} should output SVG`);
    assert.ok(rendered.svg.includes('</svg>'), `template ${tpl.id} should close SVG`);
    assert.ok(rendered.width > 100 && rendered.height > 100, `template ${tpl.id} dimensions invalid`);
    assert.ok(rendered.elementCount > 0, `template ${tpl.id} should have elements`);
  }
});

test('sequence parser handles alt/else/end, autonumber, notes, self-message, and divider', () => {
  const code = `@startuml
autonumber
title Test Sequence
actor User
participant "API Server" as api
== Auth ==
User -> api : Login
activate api
api -> api : Validate
alt OK
  api --> User : Token
else Fail
  api --> User : Error
end
deactivate api
note right of api : Local only
@enduml`;

  const parsed = parsePlantUml(code);
  assert.equal(parsed.ast.kind, 'sequence');
  if (parsed.ast.kind !== 'sequence') return;
  assert.equal(parsed.ast.autonumber, true);
  assert.equal(parsed.ast.title, 'Test Sequence');
  assert.equal(parsed.ast.participants.length, 2);
  assert.equal(parsed.diagnostics.length, 0);

  const rendered = renderPlantUml(code, { themeId: 'blueprint' });
  assert.ok(rendered.svg.includes('1. '));
  assert.ok(rendered.svg.includes('Validate'));
  assert.ok(rendered.svg.includes('Local only'));
  assert.ok(rendered.svg.includes('#0F2540'));
});

test('diagnostics flag missing @enduml and unclosed blocks', () => {
  const code = `@startuml
User -> Server : Ping
alt Missing End
  Server --> User : Pong`;

  const parsed = parsePlantUml(code);
  assert.ok(parsed.diagnostics.some((d) => d.message.includes('@enduml')));
  assert.ok(parsed.diagnostics.some((d) => d.message.includes('alt')));
});

test('activity parser handles if/else, repeat, fork, and partition', () => {
  const code = `@startuml
start
partition "Staging" {
  :Build app;
  fork
    :Run unit tests;
  fork again
    :Run lint;
  end fork
  if (All pass?) then (Yes)
    :Deploy;
  else (No)
    :Abort;
    stop
  endif
}
stop
@enduml`;

  const parsed = parsePlantUml(code);
  assert.equal(parsed.ast.kind, 'activity');
  assert.equal(parsed.diagnostics.length, 0);
  const rendered = renderPlantUml(code);
  assert.ok(rendered.svg.includes('Staging'));
  assert.ok(rendered.svg.includes('Run unit tests'));
  assert.ok(rendered.svg.includes('Deploy'));
});

test('SVG renderer escapes XML special characters safely', () => {
  const code = `@startuml
User -> Server : Query <a & b> "quoted"
@enduml`;

  const rendered = renderPlantUml(code);
  assert.ok(rendered.svg.includes('&lt;a &amp; b&gt;'));
  assert.ok(!rendered.svg.includes('<a & b>'));
});

test('transparent export omits background rect', () => {
  const code = `@startuml
User -> Server : Ping
@enduml`;
  const solid = renderPlantUml(code, { transparent: false, themeId: 'clean' });
  const trans = renderPlantUml(code, { transparent: true, themeId: 'clean' });
  assert.ok(solid.svg.includes('fill="#FFFFFF" />'));
  assert.ok(!trans.svg.includes('<rect x="0" y="0" width='));
});

test('syntax highlighter tokenizes PlantUML comments, directives, keywords, arrows, and strings', () => {
  assert.equal(tokenizePlantUmlLine("' hello")[0].kind, 'comment');
  assert.equal(tokenizePlantUmlLine('@startuml')[0].kind, 'directive');
  const tokens = tokenizePlantUmlLine('participant "Web App" as web');
  assert.equal(tokens[0].kind, 'keyword');
  assert.ok(tokens.some((t) => t.kind === 'string' && t.text === '"Web App"'));
  const arrowTokens = tokenizePlantUmlLine('a --> b : ok');
  assert.ok(arrowTokens.some((t) => t.kind === 'arrow' && t.text === '-->'));
});

test('mindmap parser creates nested hierarchy properly', () => {
  const code = `@startmindmap
* Root
** Child A
*** Leaf A1
** Child B
@endmindmap`;
  const parsed = parsePlantUml(code);
  assert.equal(parsed.ast.kind, 'mindmap');
  if (parsed.ast.kind !== 'mindmap') return;
  assert.equal(parsed.ast.root?.label, 'Root');
  assert.equal(parsed.ast.root?.children.length, 2);
  assert.equal(parsed.ast.root?.children[0].children[0].label, 'Leaf A1');
});
