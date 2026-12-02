# InssAprovaWeb — Firebase gratuito

Versão instalável para celular e computador. Esta adaptação usa **Firebase Hosting estático + Firebase Authentication com Google + Cloud Firestore no plano Spark**. Não usa Cloud Functions, App Hosting, Cloud Run nem Storage.

O plano comercial é **R$ 20,00 em pagamento único, com acesso sem vencimento**. O Pix é recebido diretamente pelo proprietário e o acesso é aprovado manualmente. As vendas começam desativadas; a chave Pix ainda precisa ser definida.

## Endereço

Projeto Firebase existente: `inssaprovaweb`. Destino de publicação: https://inssaprovaweb.web.app. A configuração local já aponta para esse projeto; a publicação depende de acesso à conta proprietária.

## Preparar a conta Google

1. No console do Firebase, crie um projeto no plano **Spark**, sem vincular uma conta de faturamento. O Analytics é opcional e não é necessário para este site.
2. Em Authentication, habilite o provedor **Google**, com o e-mail de suporte do proprietário.
3. Crie o banco **Cloud Firestore, edição Standard**, escolhendo a região adequada. As regras incluídas neste projeto substituirão o modo inicial; não abra o banco em modo público.
4. Registre um aplicativo **Web** no projeto. O Firebase Hosting disponibiliza automaticamente sua configuração em `/__/firebase/init.json` após a publicação. Para testes locais, copie `firebase-config.example.json` para `public/firebase-config.json` e preencha a configuração Web obtida no console. Esses campos identificam o aplicativo; não use chaves de conta de serviço ou Client Secret.

## Compilar e publicar

Requisitos: Node.js 22.13 ou superior; Java 21 ou superior apenas para testes do emulador.

```sh
npm ci
npm run build
npx firebase login
npx firebase use --add
npm run deploy
```

Selecione o projeto real que você criou na sua conta. A publicação inclui apenas Hosting, regras e índices do Firestore. O comando não ativa faturamento nem publica serviços de execução pagos.

## Ativar o banco e o Pix

1. Abra o endereço publicado e entre com a conta Google do proprietário: `valdenor.tavares@gmail.com`.
2. Abra **Administrar acessos**. O acesso administrativo é protegido pelas regras do Firestore, com e-mail verificado e login Google. Não basta digitar um e-mail no navegador.
3. Em **Banco protegido de questões**, importe `seed/questions.json` deste pacote. As 11.614 questões são distribuídas em 81 documentos protegidos, reduzindo leituras do Firestore. O arquivo completo não é publicado como arquivo estático.
4. Configure a chave Pix, recebedor e cidade. O preço é fixo: R$ 20,00 em pagamento único, sem vencimento.
5. Teste o fluxo com outra conta Google. Apenas depois habilite **Abrir vendas**.
6. Confira cada transferência no seu banco antes de aprovar o pedido. Informar um identificador de Pix não libera o acesso automaticamente.

## Segurança e dados

- Demonstração gratuita com 21 questões, três dificuldades e sete disciplinas.
- Clientes não podem alterar preços, criar acesso pago ou aprovar o próprio pagamento.
- Pedidos e autorizações ficam no Firestore; autenticação é gerenciada pelo Firebase Authentication.
- Histórico de estudo e favoritos ficam no navegador, separados por conta; backup JSON permite transferi-los entre aparelhos.
- As regras verificam autorizações no Firestore. Alterar a interface local não permite baixar o banco de uma conta sem acesso.
- Conteúdo já entregue a um comprador pode ser copiado por ele; não há promessa de DRM.
- A primeira carga do banco completo pode usar cerca de 81 leituras de documentos, além das verificações de conta. O cache por conta evita baixar tudo a cada sessão. Cotas gratuitas de tráfego, armazenamento e operações continuam valendo; não há garantia de disponibilidade ilimitada.
- Instalação pela tela inicial é suportada por manifesto, ícones e service worker. O carregamento de novas questões e a validação de acesso dependem da conexão.

## Testes

```sh
npm test
npm run test:rules
npm run build
```

O teste de regras usa um projeto de demonstração e um emulador local. Não cria contas reais nem realiza transferências Pix.

O banco foi aproveitado do APK 3.0.0 fornecido pelo desenvolvedor e acrescido das 300 questões autorais. Créditos são preservados em cada correção. Aplicação independente, sem vínculo com o INSS ou com o Governo Federal.

## Referência e independência

A referência Android é `alunoadsnoite/INSSAprova`, main consultada no commit `efdb3dd1722713ff2dc892b94ed2fb727a43b93f`. Nenhum arquivo ou branch Android foi alterado. O banco desta adaptação foi recuperado do pacote InssAprovaWeb-Firebase.zip anterior, proveniente do APK 3.0.0 e lote adicional; não foi possível comparar integralmente o JSON de 12 MB da branch Android nesta sessão.

## Publicação segura

Execute `npm test`, `npm run test:rules` e `npm run build` antes de `npm run deploy`. O deploy usa `.firebaserc` e não altera o plano Spark. O banco `seed/questions.json` jamais deve ser copiado para `public/` ou `dist/`. A autenticação e as regras precisam estar implantadas antes de abrir vendas.

## Versão 1.2.0

- Pagamento único de R$ 20 via Pix.
- Confirmação sem envio de comprovante.
- Liberação automática após aprovação administrativa.
- Banco protegido com 11.614 questões.
- 19 testes automatizados aprovados.

**Acesse:** https://inssaprovaweb.web.app
