// CPU scheduling experiment for a fixed-point leaky integrate-and-fire network.
use std::fmt;
use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Barrier, Mutex,
};
use std::thread;
use std::time::Instant;

#[derive(Clone, Copy, Debug)]
struct Edge {
    group: usize,
    neuron: usize,
    delay: usize,
    weight: i32,
}

#[derive(Clone, Copy)]
struct Pulse {
    step: usize,
    neuron: usize,
    weight: i32,
}

struct Network {
    units: usize,
    steps: usize,
    links: Vec<Vec<(usize, usize)>>,
    receivers: Vec<Vec<usize>>,
    outputs: Vec<Vec<Vec<Edge>>>,
    stimulus: Vec<Vec<i32>>,
}

impl Network {
    fn new(
        units: usize,
        steps: usize,
        outputs: Vec<Vec<Vec<Edge>>>,
        stimulus: Vec<Vec<i32>>,
    ) -> Self {
        let groups = outputs.len();
        assert!(units > 0 && units <= 64 && steps > 0 && groups > 0);
        assert_eq!(stimulus.len(), groups);
        let mut bounds = vec![vec![usize::MAX; groups]; groups];
        for (source, neurons) in outputs.iter().enumerate() {
            assert_eq!(neurons.len(), units);
            assert_eq!(stimulus[source].len(), units * steps);
            for edge in neurons.iter().flatten() {
                assert!(edge.group < groups && edge.neuron < units && edge.delay > 0);
                if source != edge.group {
                    let bound = &mut bounds[edge.group][source];
                    *bound = (*bound).min(edge.delay);
                }
            }
        }
        let links: Vec<Vec<_>> = bounds
            .into_iter()
            .map(|row| {
                row.into_iter()
                    .enumerate()
                    .filter(|(_, delay)| *delay != usize::MAX)
                    .collect()
            })
            .collect();
        let mut receivers = vec![Vec::new(); groups];
        for (consumer, producers) in links.iter().enumerate() {
            for &(producer, _) in producers {
                receivers[producer].push(consumer);
            }
        }
        Self {
            units,
            steps,
            links,
            receivers,
            outputs,
            stimulus,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Schedule {
    GlobalStep,
    GlobalDelay,
    LocalDelay,
    LocalLeadLimit,
}

impl Schedule {
    fn is_local(self) -> bool {
        matches!(self, Self::LocalDelay | Self::LocalLeadLimit)
    }
}

const MAX_LEAD: usize = 8;

impl fmt::Display for Schedule {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::GlobalStep => "global_step",
            Self::GlobalDelay => "global_min_delay",
            Self::LocalDelay => "local_delay",
            Self::LocalLeadLimit => "local_lead_limit",
        })
    }
}

#[derive(Default)]
struct Mailbox {
    pulses: Vec<Pulse>,
    peak: usize,
}

#[derive(Default)]
struct Counters {
    barriers: usize,
    progress_reads: usize,
    waited_steps: usize,
    cross_pulses: usize,
    batches: usize,
}

#[derive(Debug, PartialEq, Eq)]
struct State {
    spikes: Vec<u64>,
    voltage: Vec<i32>,
}

struct Result {
    states: Vec<State>,
    counters: Counters,
    peak_inbox: usize,
    micros: f64,
}

struct Shared {
    global: Barrier,
    progress: Vec<AtomicUsize>,
    inboxes: Vec<Mutex<Mailbox>>,
}

fn wait_for_inputs(
    inputs: &[(usize, usize)],
    step: usize,
    progress: &[AtomicUsize],
    observed: &mut [usize],
    counters: &mut Counters,
) {
    let mut waited = false;
    for &(producer, delay) in inputs {
        let needed = (step + 1).saturating_sub(delay);
        while observed[producer] < needed {
            counters.progress_reads += 1;
            observed[producer] = progress[producer].load(Ordering::Acquire);
            if observed[producer] < needed {
                waited = true;
                thread::yield_now();
            }
        }
    }
    counters.waited_steps += usize::from(waited);
}

fn simulate_group(
    network: &Network,
    schedule: Schedule,
    epoch: usize,
    shared: &Shared,
    group: usize,
) -> (State, Counters) {
    let mut counters = Counters::default();
    let mut observed = vec![0; network.outputs.len()];
    let mut voltage = vec![0; network.units];
    let mut spikes = Vec::with_capacity(network.steps);
    let mut future = vec![0; network.steps * network.units];
    let mut outgoing = vec![Vec::<Pulse>::new(); network.outputs.len()];
    let mut limits = network.links[group].clone();
    if schedule == Schedule::LocalLeadLimit {
        // Restrict lead over consumers before writing, without blocking on
        // a full queue. A least-advanced worker can always take its next step.
        for &consumer in &network.receivers[group] {
            if let Some((_, bound)) = limits.iter_mut().find(|(peer, _)| *peer == consumer) {
                *bound = (*bound).min(MAX_LEAD);
            } else {
                limits.push((consumer, MAX_LEAD));
            }
        }
    }
    for step in 0..network.steps {
        if schedule.is_local() {
            wait_for_inputs(
                &limits,
                step,
                &shared.progress,
                &mut observed,
                &mut counters,
            );
        } else if step > 0 && step % epoch == 0 {
            shared.global.wait();
            counters.barriers += 1;
        }

        if !network.links[group].is_empty() {
            let mut mailbox = shared.inboxes[group].lock().unwrap();
            for pulse in mailbox.pulses.drain(..) {
                assert!(
                    pulse.step >= step,
                    "a worker advanced past an incoming spike"
                );
                future[pulse.step * network.units + pulse.neuron] += pulse.weight;
            }
        }

        let mut raster = 0;
        let offset = step * network.units;
        for (neuron, value) in voltage.iter_mut().enumerate() {
            let index = offset + neuron;
            *value = (*value * 3 / 4) + network.stimulus[group][index] + future[index];
            if *value < 100 {
                continue;
            }
            *value = 0;
            raster |= 1u64 << neuron;
            for edge in &network.outputs[group][neuron] {
                let arrival = step + edge.delay;
                if arrival >= network.steps {
                    continue;
                }
                if edge.group == group {
                    future[arrival * network.units + edge.neuron] += edge.weight;
                } else {
                    outgoing[edge.group].push(Pulse {
                        step: arrival,
                        neuron: edge.neuron,
                        weight: edge.weight,
                    });
                }
            }
        }
        spikes.push(raster);

        for (consumer, batch) in outgoing.iter_mut().enumerate() {
            if batch.is_empty() {
                continue;
            }
            counters.batches += 1;
            counters.cross_pulses += batch.len();
            let mut mailbox = shared.inboxes[consumer].lock().unwrap();
            mailbox.pulses.append(batch);
            mailbox.peak = mailbox.peak.max(mailbox.pulses.len());
        }
        if schedule.is_local() {
            shared.progress[group].store(step + 1, Ordering::Release);
        }
    }
    (State { spikes, voltage }, counters)
}

fn run(network: &Network, schedule: Schedule) -> Result {
    let groups = network.outputs.len();
    let epoch = match schedule {
        Schedule::GlobalDelay => network
            .links
            .iter()
            .flatten()
            .map(|&(_, delay)| delay)
            .min()
            .unwrap_or(network.steps),
        _ => 1,
    };
    let shared = Shared {
        global: Barrier::new(groups),
        progress: (0..groups).map(|_| AtomicUsize::new(0)).collect(),
        inboxes: (0..groups)
            .map(|_| Mutex::new(Mailbox::default()))
            .collect(),
    };
    let start = Instant::now();
    let outputs = thread::scope(|scope| {
        let workers: Vec<_> = (0..groups)
            .map(|group| {
                let shared = &shared;
                scope.spawn(move || simulate_group(network, schedule, epoch, shared, group))
            })
            .collect();
        workers
            .into_iter()
            .map(|worker| worker.join().unwrap())
            .collect::<Vec<_>>()
    });
    let micros = start.elapsed().as_secs_f64() * 1e6;
    let mut counters = Counters::default();
    let mut states = Vec::with_capacity(groups);
    for (state, worker) in outputs {
        states.push(state);
        counters.barriers += worker.barriers;
        counters.progress_reads += worker.progress_reads;
        counters.waited_steps += worker.waited_steps;
        counters.cross_pulses += worker.cross_pulses;
        counters.batches += worker.batches;
    }
    let peak_inbox = shared
        .inboxes
        .into_iter()
        .map(|box_| box_.into_inner().unwrap().peak)
        .max()
        .unwrap();
    Result {
        states,
        counters,
        peak_inbox,
        micros,
    }
}

#[derive(Clone, Copy)]
enum Delays {
    Unit,
    Mixed,
    Long,
}

fn fixture(
    groups: usize,
    units: usize,
    steps: usize,
    delays: Delays,
    activity: u32,
    seed: u32,
) -> Network {
    let mut state = seed;
    let mut draw = || {
        state = state.wrapping_mul(1664525).wrapping_add(1013904223);
        state >> 16
    };
    let outputs = (0..groups)
        .map(|group| {
            (0..units)
                .map(|neuron| {
                    let mut edges: Vec<_> = (0..4)
                        .map(|offset| Edge {
                            group,
                            neuron: (neuron + offset * 7 + 1) % units,
                            delay: 1 + offset % 3,
                            weight: 26,
                        })
                        .collect();
                    for offset in 1..=2.min(groups - 1) {
                        let delay = match delays {
                            Delays::Unit => 1,
                            Delays::Mixed if group == 0 && neuron == 0 && offset == 1 => 1,
                            _ => 8,
                        };
                        edges.push(Edge {
                            group: (group + offset) % groups,
                            neuron: (neuron + group + offset * 3) % units,
                            delay,
                            weight: 29,
                        });
                    }
                    edges
                })
                .collect()
        })
        .collect();
    let stimulus = (0..groups)
        .map(|_| {
            (0..units * steps)
                .map(|_| if draw() % 1000 < activity { 108 } else { 0 })
                .collect()
        })
        .collect();
    Network::new(units, steps, outputs, stimulus)
}

fn main() {
    const TRIALS: usize = 24;
    const MODES: [Schedule; 4] = [
        Schedule::GlobalStep,
        Schedule::GlobalDelay,
        Schedule::LocalDelay,
        Schedule::LocalLeadLimit,
    ];
    println!("condition,mode,trial,seed,groups,units,steps,wall_us,spikes,cross_pulses,batches,barrier_entries,progress_reads,waited_steps,peak_inbox");
    for (condition, delays, activity) in [
        ("unit_sparse", Delays::Unit, 14),
        ("mixed_sparse", Delays::Mixed, 14),
        ("long_sparse", Delays::Long, 14),
        ("mixed_active", Delays::Mixed, 100),
    ] {
        for mode in MODES {
            run(&fixture(4, 64, 250, delays, activity, 11), mode);
        }
        for trial in 0..TRIALS {
            let seed = 1001 + trial as u32;
            let network = fixture(4, 64, 1000, delays, activity, seed);
            let mut reference = None;
            for offset in 0..MODES.len() {
                let mode = MODES[(trial + offset) % MODES.len()];
                let result = run(&network, mode);
                if let Some(expected) = &reference {
                    assert_eq!(&result.states, expected);
                }
                let fired: u32 = result
                    .states
                    .iter()
                    .flat_map(|state| &state.spikes)
                    .map(|step| step.count_ones())
                    .sum();
                let c = result.counters;
                println!(
                    "{condition},{mode},{trial},{seed},4,64,1000,{:.3},{fired},{},{},{},{},{},{}",
                    result.micros,
                    c.cross_pulses,
                    c.batches,
                    c.barriers,
                    c.progress_reads,
                    c.waited_steps,
                    result.peak_inbox
                );
                if reference.is_none() {
                    reference = Some(result.states);
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn late_producer_and_silent_input_preserve_exact_arrival_step() {
        let edge = Edge {
            group: 0,
            neuron: 0,
            delay: 3,
            weight: 100,
        };
        let network = Network::new(
            1,
            6,
            vec![
                vec![vec![]],
                vec![vec![edge]],
                vec![vec![Edge { delay: 1, ..edge }]],
            ],
            vec![vec![0; 6], vec![0, 110, 0, 0, 0, 0], vec![0; 6]],
        );
        for mode in [
            Schedule::GlobalStep,
            Schedule::GlobalDelay,
            Schedule::LocalDelay,
            Schedule::LocalLeadLimit,
        ] {
            let result = run(&network, mode);
            assert_eq!(result.states[0].spikes, [0, 0, 0, 0, 1, 0]);
            assert_eq!(result.states[1].spikes, [0, 1, 0, 0, 0, 0]);
            assert_eq!(result.states[2].spikes, [0; 6]);
            assert_eq!(result.counters.cross_pulses, 1);
        }
    }

    #[test]
    fn unit_and_mixed_delay_cycles_match_across_multiple_schedules() {
        for delays in [Delays::Unit, Delays::Mixed, Delays::Long] {
            let network = fixture(4, 16, 101, delays, 100, 307);
            let baseline = run(&network, Schedule::GlobalStep).states;
            for _ in 0..3 {
                assert_eq!(run(&network, Schedule::GlobalDelay).states, baseline);
                assert_eq!(run(&network, Schedule::LocalDelay).states, baseline);
                assert_eq!(run(&network, Schedule::LocalLeadLimit).states, baseline);
            }
        }
    }

    #[test]
    #[should_panic]
    fn zero_delay_is_outside_the_schedulers_contract() {
        let edge = Edge {
            group: 1,
            neuron: 0,
            delay: 0,
            weight: 100,
        };
        Network::new(
            1,
            1,
            vec![vec![vec![edge]], vec![vec![]]],
            vec![vec![0], vec![0]],
        );
    }
}
