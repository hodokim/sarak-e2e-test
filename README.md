# 사락 핵심 흐름 테스트

사락 운영 웹을 모바일 폭(447 × 861px)에서 테스트합니다. Node.js, npm, Google Chrome이 필요합니다.

```sh
npm ci
npm test
```

`npm test`는 비로그인 상태에서 전체 서비스 메뉴의 로그인 버튼, 예스24 회원 로그인 화면 진입, 통합 검색을 검증합니다.

회원 화면을 확인할 때는 Chrome 창에서 직접 로그인한 뒤 실행합니다.

```sh
npm run login
npm run test:member
```

로그인 후에는 아래 조회 기능을 테스트합니다.

- 공통 — 전체 서비스 메뉴, 친구 추천, 인기 탭 전환, 알림 빈 상태, 통합 검색, 글쓰기 메뉴
- 독서노트 — 책 추가 화면과 검색, 독서 목표 입력 화면, 읽기 상태 탭, 완독 목록, 읽고 싶은 책의 빈 상태, 필터 선택지
- 독서모임 — 전체 모임 영역과 상세, 분야·지역·정렬 선택지, 가입 신청 버튼, 모임 중인 도서, 모임 개설 첫 화면
- 나의 사락 — 프로필과 독서 활동, 포스트, 리스트, 팔로워·팔로잉 전환, 배지, 별점, MY, 참여 중인 모임의 빈 상태

빈 상태와 완독·배지·별점 같은 데이터 의존 항목은 해당 상태의 계정에서 확인합니다.

`NOTE-07`과 `MY-08`은 완독 책이 1권 이상이고 참여 중인 모임이 0개인 테스트 계정에서 함께 실행할 수 있습니다. 해당 계정으로 직접 로그인한 뒤 `npm run test:member -- --grep 'NOTE-07|MY-08'`을 실행합니다. 목록 로딩 후 데이터 조건이 맞지 않는 항목은 리포트에 건너뜀으로 표시됩니다.

로그인이 만료되면 `npm run login`으로 갱신하세요. 로그인 상태 파일 `playwright/.auth/member.json`은 로컬에서만 사용하고 공유하거나 저장소에 올리지 마세요.

```sh
npm run test:all
npm run report
```

`test:all`은 비로그인과 회원 테스트를 함께 실행합니다. 리포트에는 커버리지 시트의 검증 항목 ID가 표시됩니다. `npm run login`은 직접 로그인한 뒤 사락 홈 복귀와 회원 화면 표시(`COM-03`)를 확인하고, 로그인 세션을 로컬에 저장합니다. 실행 리포트는 `playwright-report/login-return`에서 열 수 있습니다.

## 전체 테스트를 한 리포트에서 보기

```sh
npm run test:full
npm run report:full
```

Chrome에서 직접 로그인하면 Playwright가 계정을 확인한 뒤 기본 31건과 별도 8건을 순서대로 실행합니다. 기본 변경 대상은 `bahakk`이며, 다른 승인된 계정을 사용할 때는 `SARAK_TEST_ACCOUNT`를 지정합니다. 각 변경 테스트의 임시 기록 정리 또는 기존 값 복구 결과는 통합 리포트에서 확인할 수 있습니다.

`npm run test:scheduled`는 로컬에 저장된 로그인 세션으로 실행합니다. 세션이 만료됐거나 계정이 일치하지 않으면 계정 변경 테스트로 넘어가지 않습니다. 실행별 리포트는 `playwright-report/scheduled` 아래에 저장하고, 이 모드의 COM-03은 기존 세션 접근만 확인합니다.

## 책 추가, 독서 목표 저장, 도서 분야 필터

```sh
SARAK_NOTE_ACCOUNT=bahakk npm run test:note-settings
npm exec playwright show-report playwright-report/note-settings
```

책 추가 저장(`NOTE-04`)은 임시 책이 선택한 상태에 표시되는지 확인한 뒤 해당 기록만 삭제합니다. 독서 목표(`NOTE-06`)는 이미 목표가 설정된 계정에서 실행하며, 저장한 값을 재조회한 뒤 기존 권수로 되돌립니다. 도서 분야 필터(`NOTE-10`)는 실행 중에만 서로 다른 분야의 임시 책 두 권을 ‘읽고 싶어요’에 추가합니다. 두 분야를 각각 확인하고 필터와 임시 기록을 정리한 뒤, 새 세션에서 기존 목록을 대조합니다. 지정 도서가 이미 등록된 계정에서는 추가 전에 중단합니다.

## 등록과 정리까지 검증하는 테스트

별도 명령으로 운영 웹에서 임시 포스트와 비공개 리스트의 등록·재조회·삭제를 확인합니다. 포스트와 리스트는 실행별 고유 제목을 사용합니다.

```sh
npm run test:lifecycle
npm exec playwright show-report playwright-report/lifecycle
```

이 테스트는 직접 실행할 때만 포함됩니다. 회원 세션이 필요합니다. 책 추가 저장과 목표 저장의 기존 항목은 별도로 관리합니다.

### 완독 전환과 기존 독서 기록 유지

`NOTE-11`은 독서 기록 변경을 허용한 계정으로 로그인한 뒤 단독으로 실행합니다. 아래 계정 ID는 이번에 검증한 예시입니다.

```sh
SARAK_NOTE_ACCOUNT=bahakk npm run test:note-completion
npm exec playwright show-report playwright-report/note-completion
```

서버 응답과 화면 목록이 일치할 때까지 기다린 뒤 두 임시 책을 사용해 완독 전환과 정리를 검증합니다. 지정한 책이 기존 목록에 있거나 선택한 계정과 로그인 계정이 다르면 저장 전에 중단합니다. 이미 있던 기록에 변화가 감지되면 추가 삭제를 멈추고 실패로 보고합니다. 정상 완료 시 새 세션에서 기존 기록과 임시 책의 정리 상태를 확인합니다.

### 비공개 독서모임 개설과 삭제

`CLUB-07`은 모임 개설을 허용한 계정으로 로그인한 뒤 단독으로 실행합니다.

```sh
SARAK_CLUB_ACCOUNT=bahakk npm run test:club-creation
npm exec playwright show-report playwright-report/club-creation
```

작성 중인 모임 초안이 있으면 개설을 시작하기 전에 중단합니다. 임시 모임을 비공개로 개설하고 목록에서 다시 연 뒤, 이번 실행의 제목과 모임 ID를 대조해 그 모임만 삭제합니다. 새 세션에서 기존 모임 목록이 유지되고 임시 모임의 상세 응답이 삭제 상태인지 확인합니다.

## 화면 ID로 관련 테스트 찾기

화면과 테스트의 연결은 [화면지도 데이터](./screens.json)의 `testIds`에 기록합니다.
독서모임 상세(`club-detail`)에는 `CLUB-03`과 `CLUB-04`가 연결돼 있습니다.
Playwright는 이 값을 읽어 리포트와 실행 필터에 화면 ID를 붙입니다.
커버리지 시트의 **테스트 항목 → 화면 ID**에서는 같은 화면을 바로 열 수 있습니다.

```sh
npm run test:member -- --grep @club-detail
```

## 테스트 범위와 실행 결과

[사락 핵심 흐름 테스트 커버리지](https://docs.google.com/spreadsheets/d/1yPd3z7EXrB_eU396dZYt1qwQvT0YbdXD6gt0VA5D0xU/edit#gid=1055295973)에서 테스트 ID, 기대 결과, 실행 조건과 제외 범위를 확인합니다.
배포 전에는 **배포 전 확인**에서 관련 ID를 고르고, 각 테스트의 조건에 맞는 계정과 데이터를 준비합니다.
회차별 통과·실패·건너뜀은 Playwright HTML 리포트에서 확인합니다. 결과를 시트에 옮겨 적는 대신, 새 메뉴나 예외 흐름이 생길 때 시트와 테스트를 함께 갱신합니다.

