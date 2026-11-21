import { RackStage } from './sections/RackStage';
import { Numbers } from './sections/Numbers';
import { Chapters } from './sections/Chapters';
import { Finale } from './sections/Finale';

export function App() {
  return (
    <main className="bg-white text-gray-900">
      <RackStage />
      <Numbers />
      <Chapters />
      <Finale />
    </main>
  );
}

export default App;
